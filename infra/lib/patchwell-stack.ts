import * as path from 'node:path';

import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Platform } from 'aws-cdk-lib/aws-ecr-assets';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import * as cr from 'aws-cdk-lib/custom-resources';
import type { Construct } from 'constructs';

export interface Brand {
  /** The brand's id, as in `EXPO_PUBLIC_BRAND`. */
  readonly id: string;
  /** The folder with that brand's web build (`expo export --platform web`). */
  readonly dist: string;
}

export interface PatchwellStackProps extends cdk.StackProps {
  /** One web address per brand. Each serves its build and sends `/api/*` to the API. */
  readonly brands: readonly Brand[];
  /** The folder with the API's Dockerfile. */
  readonly apiDir: string;
  /** SSM SecureString with the model API key (#16). Left out until the owner creates it. */
  readonly modelKeyParameter?: string;
}

/**
 * The public demo (docs/deploy.md). Each brand's address is a CloudFront distribution: the web
 * build from S3, and `/api/*` to a load balancer that accepts only CloudFront, in front of one
 * Fargate task with the API, its scheduler and its queue worker. PostgreSQL is RDS in subnets
 * with no route to the internet. There is no NAT gateway: the task has a public address instead.
 */
export class PatchwellStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: PatchwellStackProps) {
    super(scope, id, props);

    const vpc = new ec2.Vpc(this, 'Vpc', {
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: 'public', subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
        { name: 'data', subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    const database = new rds.DatabaseInstance(this, 'Database', {
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_17 }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      credentials: rds.Credentials.fromGeneratedSecret('patchwell'),
      databaseName: 'patchwell',
      allocatedStorage: 20,
      storageType: rds.StorageType.GP3,
      storageEncrypted: true,
      multiAz: false,
      publiclyAccessible: false,
      backupRetention: cdk.Duration.days(1),
      deletionProtection: false,
      removalPolicy: cdk.RemovalPolicy.SNAPSHOT,
    });
    const dbSecret = database.secret;
    if (!dbSecret) throw new Error('The database has no generated secret.');

    // 32 letters and digits: a valid AES-256 key for Laravel's APP_KEY without a base64: prefix.
    const appKey = new secretsmanager.Secret(this, 'AppKey', {
      description: 'Laravel APP_KEY of the Patchwell demo',
      generateSecretString: { passwordLength: 32, excludePunctuation: true },
    });

    const secrets: Record<string, ecs.Secret> = {
      APP_KEY: ecs.Secret.fromSecretsManager(appKey),
      DB_HOST: ecs.Secret.fromSecretsManager(dbSecret, 'host'),
      DB_PORT: ecs.Secret.fromSecretsManager(dbSecret, 'port'),
      DB_DATABASE: ecs.Secret.fromSecretsManager(dbSecret, 'dbname'),
      DB_USERNAME: ecs.Secret.fromSecretsManager(dbSecret, 'username'),
      DB_PASSWORD: ecs.Secret.fromSecretsManager(dbSecret, 'password'),
    };
    if (props.modelKeyParameter) {
      secrets.ANTHROPIC_API_KEY = ecs.Secret.fromSsmParameter(
        ssm.StringParameter.fromSecureStringParameterAttributes(this, 'ModelKey', {
          parameterName: props.modelKeyParameter,
        }),
      );
    }

    const environment: Record<string, string> = {
      APP_ENV: 'production',
      APP_DEBUG: 'false',
      LOG_CHANNEL: 'stderr',
      LOG_LEVEL: 'info',
      DB_CONNECTION: 'pgsql',
      DB_SSLMODE: 'require',
      CACHE_STORE: 'database',
      QUEUE_CONNECTION: 'database',
      SESSION_DRIVER: 'array',
      PATCHWELL_VIEWER_ADDRESS_HEADER: 'CloudFront-Viewer-Address',
      PATCHWELL_DEMO_RESET: 'true',
      // The scheduling assistant passed its evals (#16). It is on only with the model key, since
      // without one it would answer "unavailable" to every message.
      PATCHWELL_SCHEDULING_ASSISTANT: props.modelKeyParameter ? 'true' : 'false',
    };

    const cluster = new ecs.Cluster(this, 'Cluster', { vpc });
    const task = new ecs.FargateTaskDefinition(this, 'Api', {
      cpu: 512,
      memoryLimitMiB: 1024,
      runtimePlatform: {
        cpuArchitecture: ecs.CpuArchitecture.ARM64,
        operatingSystemFamily: ecs.OperatingSystemFamily.LINUX,
      },
    });
    const image = ecs.ContainerImage.fromAsset(props.apiDir, { platform: Platform.LINUX_ARM64 });
    const logGroup = new logs.LogGroup(this, 'Logs', {
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    // The same check as the image's HEALTHCHECK, which ECS does not read.
    const webHealth: ecs.HealthCheck = {
      command: [
        'CMD-SHELL',
        `php -r 'exit(@file_get_contents("http://127.0.0.1:8080/up") === false ? 1 : 0);'`,
      ],
      interval: cdk.Duration.seconds(15),
      timeout: cdk.Duration.seconds(5),
      startPeriod: cdk.Duration.seconds(90),
      retries: 3,
    };
    const container = (role: 'web' | 'scheduler' | 'queue', healthCheck?: ecs.HealthCheck) =>
      task.addContainer(role, {
        image,
        command: [role],
        environment,
        secrets,
        essential: true,
        healthCheck,
        // The queue worker exits every hour (`--max-time`, docker/entrypoint.sh). Without this its
        // exit stops the only task, and the API with it (#71).
        ...(role === 'queue' && { enableRestartPolicy: true, restartAttemptPeriod: cdk.Duration.seconds(60) }),
        logging: ecs.LogDrivers.awsLogs({ logGroup, streamPrefix: role }),
      });

    const web = container('web', webHealth);
    web.addPortMappings({ containerPort: 8080 });
    // The web container migrates on start, so the other two wait until it answers.
    for (const role of ['scheduler', 'queue'] as const) {
      container(role).addContainerDependencies({
        container: web,
        condition: ecs.ContainerDependencyCondition.HEALTHY,
      });
    }

    const serviceSecurityGroup = new ec2.SecurityGroup(this, 'ApiSecurityGroup', { vpc });
    const service = new ecs.FargateService(this, 'Service', {
      cluster,
      taskDefinition: task,
      desiredCount: 1,
      assignPublicIp: true,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      securityGroups: [serviceSecurityGroup],
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
      circuitBreaker: { enable: true, rollback: true },
      enableExecuteCommand: true,
      healthCheckGracePeriod: cdk.Duration.seconds(120),
    });
    database.connections.allowDefaultPortFrom(service, 'The API task');

    // The load balancer answers only CloudFront: its security group admits the AWS-managed
    // prefix list of CloudFront's origin-facing addresses, looked up when the stack deploys.
    const prefixList = new cr.AwsCustomResource(this, 'CloudFrontPrefixList', {
      onUpdate: {
        service: 'EC2',
        action: 'describeManagedPrefixLists',
        parameters: {
          Filters: [{ Name: 'prefix-list-name', Values: ['com.amazonaws.global.cloudfront.origin-facing'] }],
        },
        physicalResourceId: cr.PhysicalResourceId.of('cloudfront-origin-facing'),
        outputPaths: ['PrefixLists.0.PrefixListId'],
      },
      policy: cr.AwsCustomResourcePolicy.fromSdkCalls({
        resources: cr.AwsCustomResourcePolicy.ANY_RESOURCE,
      }),
      installLatestAwsSdk: false,
    });
    const albSecurityGroup = new ec2.SecurityGroup(this, 'LoadBalancerSecurityGroup', {
      vpc,
      allowAllOutbound: false,
      description: 'CloudFront only',
    });
    albSecurityGroup.addIngressRule(
      ec2.Peer.prefixList(prefixList.getResponseField('PrefixLists.0.PrefixListId')),
      ec2.Port.tcp(80),
      'CloudFront origin-facing addresses',
    );
    const loadBalancer = new elbv2.ApplicationLoadBalancer(this, 'LoadBalancer', {
      vpc,
      internetFacing: true,
      securityGroup: albSecurityGroup,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
    });
    loadBalancer.addListener('Http', { port: 80, open: false }).addTargets('Api', {
      port: 8080,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targets: [service.loadBalancerTarget({ containerName: 'web', containerPort: 8080 })],
      healthCheck: { path: '/up', healthyHttpCodes: '200', interval: cdk.Duration.seconds(15) },
      deregistrationDelay: cdk.Duration.seconds(10),
    });

    const apiOrigin = new origins.LoadBalancerV2Origin(loadBalancer, {
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
      readTimeout: cdk.Duration.seconds(30),
    });
    // Single-page app: a path with no file extension is a screen, so it gets index.html. The one
    // exception is /howto, a page of its own (docs/howto, #71).
    const spaRewrite = new cloudfront.Function(this, 'SpaRewrite', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        "function handler(event) { var r = event.request; if (r.uri === '/howto' || r.uri === '/howto/') { r.uri = '/howto/index.html'; } else if (r.uri.indexOf('.') === -1) { r.uri = '/index.html'; } return r; }",
      ),
    });

    for (const brand of props.brands) {
      const bucket = new s3.Bucket(this, `${brand.id}Web`, {
        blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
        encryption: s3.BucketEncryption.S3_MANAGED,
        enforceSSL: true,
        removalPolicy: cdk.RemovalPolicy.DESTROY,
        autoDeleteObjects: true,
      });
      const distribution = new cloudfront.Distribution(this, `${brand.id}Site`, {
        comment: `Patchwell demo: ${brand.id}`,
        priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
        defaultRootObject: 'index.html',
        defaultBehavior: {
          origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
          functionAssociations: [
            { function: spaRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
          ],
        },
        additionalBehaviors: {
          '/api/*': {
            origin: apiOrigin,
            viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
            allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
            cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
            // Every viewer header (Authorization, Idempotency-Key) plus CloudFront-Viewer-Address.
            originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_AND_CLOUDFRONT_2022,
          },
        },
      });
      new s3deploy.BucketDeployment(this, `${brand.id}Deploy`, {
        sources: [s3deploy.Source.asset(path.resolve(brand.dist))],
        destinationBucket: bucket,
        distribution,
        distributionPaths: ['/*'],
        memoryLimit: 512,
      });
      new cdk.CfnOutput(this, `${brand.id}Url`, {
        value: `https://${distribution.distributionDomainName}`,
        description: `The ${brand.id} web app. Its API is this address plus /api/v1`,
      });
    }

    new cdk.CfnOutput(this, 'ClusterName', { value: cluster.clusterName });
    new cdk.CfnOutput(this, 'ServiceName', { value: service.serviceName });
    new cdk.CfnOutput(this, 'LogGroup', { value: logGroup.logGroupName });
  }
}
