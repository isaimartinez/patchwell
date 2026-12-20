<?php

declare(strict_types=1);

namespace App\Exceptions;

use RuntimeException;

/**
 * `patchwell:assign-pro` cannot give the visit to that pro, with the reason for the person running
 * it (#18). Thrown inside the assignment's transaction, so nothing is kept.
 */
final class AssignRefused extends RuntimeException {}
