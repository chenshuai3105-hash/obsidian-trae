export interface McpResource {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: 'vault' | 'notes' | 'plugins' | 'graph';
}

export interface McpResourceData {
  resourceId: string;
  data: unknown;
  timestamp: number;
}
