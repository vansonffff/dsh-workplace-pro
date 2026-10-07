/**
 * Host face of the `workspaceProfile` Typert Remote.
 *
 * `@deepseek-ai/dsh-typert-loader` discovers this module because the package
 * declares `"./typert"` in its `exports`: when the loader entry mounts, the
 * loader imports this module, calls `ctx.typert.register(TYPERT)`, and withdraws
 * the registration on unmount. Nothing in DSH core needs to know this package
 * exists.
 *
 * Manifest 装配直接消费唯一契约源；客户端产物在构建时生成。
 *
 * @module dsh-workspace-profile/typert.host
 */

import { z } from 'zod';

import {
  REMOTE_INVOCATIONS,
  WORKSPACE_PROFILE_NAMESPACE,
  WORKSPACE_PROFILE_PACKAGE,
  buildRemoteDescriptors,
} from './src/profile/remote/invocations.js';
import { hostSchema } from './src/profile/remote/schemas.js';

/**
 * The manifest registered into `ctx.typert`.
 *
 * `model.services` stays empty: that array declares Cordis-service projections,
 * and a facade that exposes methods has none — an honest empty rather than a
 * fabricated surface.
 *
 * @type {any}
 */
export const TYPERT = {
  package: WORKSPACE_PROFILE_PACKAGE,
  face: 'host',
  schemas: [],
  invocations: buildRemoteDescriptors({
    parameterSchema: (kind) => hostSchema(z, kind),
    // The business value only. The Gateway adds the `{ ok, value }` envelope on
    // the wire; validating a second one here rejected every result the first time
    // this pattern was tried in this workspace.
    valueSchema: (kind) => hostSchema(z, kind),
  }),
  model: { services: [], events: [], objects: [] },
};

export { REMOTE_INVOCATIONS, WORKSPACE_PROFILE_NAMESPACE, WORKSPACE_PROFILE_PACKAGE };
