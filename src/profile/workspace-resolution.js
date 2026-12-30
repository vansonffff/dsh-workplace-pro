/** Workspace identity follows session membership, even when two roots coincide. */
export class WorkspaceResolver {
  constructor({ getRegistry, logger }) {
    this.getRegistry = getRegistry;
    this.logger = logger;
  }

  list() {
    const registry = this.getRegistry();
    if (!registry) return [];
    return registry.list().map(entity => ({
      id: entity.id,
      path: registry.environments.mainDirectory(entity.defaultEnvironmentId),
      title: entity.title,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
      sessionIds: [...entity.sessionIds],
    }));
  }

  workspaceIdForAgent(agent) {
    const id = agent?.session?.id;
    return id ? this.getRegistry()?.resolveBySession(id)?.id : undefined;
  }

  async resolveAgent(agent) {
    return this.workspaceIdForAgent(agent);
  }

  describe(id) {
    return this.list().find(workspace => workspace.id === id);
  }

  knownIds() {
    return new Set(this.list().map(workspace => workspace.id));
  }
}
