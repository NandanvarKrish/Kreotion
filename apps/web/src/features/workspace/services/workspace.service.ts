import {
  CreateWorkspaceInputSchema,
  UpdateWorkspaceInputSchema,
  type CreateWorkspaceInput,
  type ObsidianImportRequest,
  type ObsidianImportResult,
  type UpdateWorkspaceInput,
  type VaultInfo,
  type WorkspaceExportResult,
  type WorkspaceSummary,
} from '@kreotion/shared';
import { apiRequest } from '@/lib/api-client';

export async function fetchVaultInfo(): Promise<VaultInfo> {
  return apiRequest<VaultInfo>('/api/vault');
}

export async function openVaultDirectory(vaultPath: string): Promise<VaultInfo> {
  return apiRequest<VaultInfo>('/api/vault/open', {
    method: 'POST',
    body: { vaultPath },
  });
}

export async function persistActiveWorkspace(
  workspaceId: string | null,
): Promise<VaultInfo> {
  return apiRequest<VaultInfo>('/api/vault/active-workspace', {
    method: 'POST',
    body: { workspaceId },
  });
}

export async function importObsidianVault(
  input: ObsidianImportRequest,
): Promise<ObsidianImportResult> {
  return apiRequest<ObsidianImportResult>('/api/vault/obsidian/import', {
    method: 'POST',
    body: input,
  });
}

export async function exportWorkspaceMarkdown(
  workspaceId: string,
  targetPath: string,
): Promise<WorkspaceExportResult> {
  return apiRequest<WorkspaceExportResult>(
    `/api/workspaces/${workspaceId}/export`,
    {
      method: 'POST',
      body: { targetPath },
    },
  );
}

export async function fetchOpenWorkspaces(): Promise<WorkspaceSummary[]> {
  return apiRequest<WorkspaceSummary[]>('/api/workspaces');
}

export async function createWorkspace(
  input: CreateWorkspaceInput,
): Promise<WorkspaceSummary> {
  const parsed = CreateWorkspaceInputSchema.parse(input);
  return apiRequest<WorkspaceSummary>('/api/workspaces', {
    method: 'POST',
    body: parsed,
  });
}

export async function updateWorkspace(
  workspaceId: string,
  input: UpdateWorkspaceInput,
): Promise<WorkspaceSummary> {
  const parsed = UpdateWorkspaceInputSchema.parse(input);
  return apiRequest<WorkspaceSummary>(`/api/workspaces/${workspaceId}`, {
    method: 'PATCH',
    body: parsed,
  });
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  await apiRequest<{ deleted: boolean }>(`/api/workspaces/${workspaceId}`, {
    method: 'DELETE',
  });
}
