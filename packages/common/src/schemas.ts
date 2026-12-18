import { z } from 'zod';

// Shared DTOs (common-lib/dto) and Kafka events (common-lib/event). Field names match the Java records.

export const UserDtoSchema = z.object({
  id: z.number().int(),
  username: z.string(),
  name: z.string().nullable(),
});
export type UserDto = z.infer<typeof UserDtoSchema>;

export const PlanDtoSchema = z.object({
  id: z.number().int().nullable(),
  name: z.string().nullable(),
  maxProjects: z.number().int().nullable(),
  maxTokensPerDay: z.number().int().nullable(),
  unlimitedAi: z.boolean().nullable(),
  price: z.string().nullable(),
});
export type PlanDto = z.infer<typeof PlanDtoSchema>;

export const FileNodeSchema = z.object({ path: z.string() });
export type FileNode = z.infer<typeof FileNodeSchema>;

export const FileTreeDtoSchema = z.object({ files: z.array(FileNodeSchema) });
export type FileTreeDto = z.infer<typeof FileTreeDtoSchema>;

/** Topic `file-storage-request-event`, key `project-<projectId>`. */
export const FileStoreRequestEventSchema = z.object({
  projectId: z.number().int(),
  sagaId: z.string(),
  filePath: z.string(),
  content: z.string(),
  userId: z.number().int(),
});
export type FileStoreRequestEvent = z.infer<typeof FileStoreRequestEventSchema>;

/** Topic `file-store-responses`. */
export const FileStoreResponseEventSchema = z.object({
  sagaId: z.string(),
  success: z.boolean(),
  errorMessage: z.string().nullable().optional(),
  projectId: z.number().int(),
});
export type FileStoreResponseEvent = z.infer<typeof FileStoreResponseEventSchema>;

export const KafkaTopics = {
  FILE_STORAGE_REQUEST: 'file-storage-request-event',
  FILE_STORE_RESPONSES: 'file-store-responses',
} as const;

export const KafkaGroups = {
  WORKSPACE: 'workspace-group',
  INTELLIGENCE: 'intelligence-group',
} as const;
