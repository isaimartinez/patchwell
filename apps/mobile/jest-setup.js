/* global jest */
require('react-native-reanimated').setUpTests();

// Native modules that Jest cannot load. Node makes the UUIDs, and the network starts connected.
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  randomUUID: () => require('node:crypto').randomUUID(),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
