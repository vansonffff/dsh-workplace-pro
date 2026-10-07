// 自动生成：pnpm generate:remote；源 src/profile/remote/invocations.js。
export const WORKSPACE_PROFILE_PACKAGE = "dsh-workplace-pro";
export const WORKSPACE_PROFILE_NAMESPACE = "workspaceProfile";
export const INVOCATIONS = [
  {
    "method": "snapshot",
    "implementation": "remoteSnapshot",
    "parameters": [],
    "cancellable": true
  },
  {
    "method": "features",
    "implementation": "remoteFeatures",
    "parameters": [],
    "cancellable": true
  },
  {
    "method": "setFeature",
    "implementation": "remoteSetFeature",
    "parameters": [
      {
        "name": "args"
      }
    ]
  },
  {
    "method": "skills",
    "implementation": "remoteSkills",
    "parameters": [
      {
        "name": "args"
      }
    ],
    "cancellable": true
  },
  {
    "method": "previewInjection",
    "implementation": "remotePreviewInjection",
    "parameters": [
      {
        "name": "args"
      }
    ],
    "cancellable": true
  },
  {
    "method": "matter",
    "implementation": "remoteMatter",
    "parameters": [
      {
        "name": "args"
      }
    ],
    "cancellable": true
  },
  {
    "method": "models",
    "implementation": "remoteModels",
    "parameters": [],
    "cancellable": true
  },
  {
    "method": "validateRoute",
    "implementation": "remoteValidateRoute",
    "parameters": [
      {
        "name": "args"
      }
    ],
    "cancellable": true
  },
  {
    "method": "subagentsForSession",
    "implementation": "remoteSubagentsForSession",
    "parameters": [
      {
        "name": "args"
      }
    ],
    "cancellable": true
  },
  {
    "method": "savePolicy",
    "implementation": "remoteSavePolicy",
    "parameters": [
      {
        "name": "args"
      }
    ]
  },
  {
    "method": "putSubagent",
    "implementation": "remotePutSubagent",
    "parameters": [
      {
        "name": "args"
      }
    ]
  },
  {
    "method": "duplicateSubagent",
    "implementation": "remoteDuplicateSubagent",
    "parameters": [
      {
        "name": "args"
      }
    ]
  },
  {
    "method": "removeSubagent",
    "implementation": "remoteRemoveSubagent",
    "parameters": [
      {
        "name": "args"
      }
    ]
  },
  {
    "method": "setSkillState",
    "implementation": "remoteSetSkillState",
    "parameters": [
      {
        "name": "args"
      }
    ]
  },
  {
    "method": "pruneOrphan",
    "implementation": "remotePruneOrphan",
    "parameters": [
      {
        "name": "args"
      }
    ]
  }
];
const REMOTE_INVOCATIONS = INVOCATIONS;
function buildRemoteDescriptors({ parameterSchema, valueSchema }) {
  const namespace = WORKSPACE_PROFILE_NAMESPACE;
  return REMOTE_INVOCATIONS.map((invocation) => ({
    id: `${WORKSPACE_PROFILE_PACKAGE}#${namespace}/${invocation.method}`,
    service: namespace,
    namespace,
    method: invocation.method,
    // The alias the strict dispatcher invokes. Always present: every Remote
    // member is a `remoteX` wrapper, because the public signatures are exactly
    // what the Gateway refuses.
    implementation: invocation.implementation,
    invocation: { kind: 'direct' },
    parameters: invocation.parameters.map((parameter) => ({
      name: parameter.name,
      wire: parameter.name,
      source: 'json',
      acceptsUndefined: false,
      codec: {
        mode: 'strict',
        typeSymbol: `${WORKSPACE_PROFILE_PACKAGE}#${namespace}/${invocation.method}:${parameter.name}`,
        create: () => parameterSchema('freeObject'),
      },
    })),
    ...(invocation.cancellable ? { cancellation: { parameter: 'signal' } } : {}),
    result: {
      mode: 'strict',
      typeSymbol: `${WORKSPACE_PROFILE_PACKAGE}#${namespace}/${invocation.method}:result`,
      create: () => valueSchema('freeObject'),
    },
  }));
}
export function buildClientDescriptors(schema) {
  return buildRemoteDescriptors({ parameterSchema: schema, valueSchema: schema });
}
export const TYPERT_REMOTE = {
  package: WORKSPACE_PROFILE_PACKAGE,
  descriptors: buildClientDescriptors(() => ({ mode: 'strict', parse: value => value })),
};
export default TYPERT_REMOTE;
