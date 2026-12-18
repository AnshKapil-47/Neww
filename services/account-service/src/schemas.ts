import { z } from 'zod';
import { PlanDtoSchema } from '@lovable/common';

// Request DTOs. Java annotated @Email/@Size on the records but never put @Valid on the controller
// parameters, so nothing was enforced. Signup now enforces the declared constraints; login only
// requires non-empty strings (existing accounts may predate the constraints).
export const SignUpRequestSchema = z.object({
  username: z.email(),
  name: z.string().min(1).max(30),
  password: z.string().min(4).max(50),
});
export type SignUpRequest = z.infer<typeof SignUpRequestSchema>;

export const LoginRequestSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const UserProfileResponseSchema = z.object({
  id: z.number().int(),
  username: z.string(),
  name: z.string().nullable(),
});
export type UserProfileResponse = z.infer<typeof UserProfileResponseSchema>;

export const AuthResponseSchema = z.object({
  token: z.string(),
  user: UserProfileResponseSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const SubscriptionResponseSchema = z.object({
  plan: PlanDtoSchema.nullable(),
  status: z.string().nullable(),
  currentPeriodEnd: z.string().nullable(),
  tokensUsedThisCycle: z.number().int().nullable(),
});
export type SubscriptionResponse = z.infer<typeof SubscriptionResponseSchema>;

export const CheckoutRequestSchema = z.object({ planId: z.number().int() });
export const CheckoutResponseSchema = z.object({ checkoutUrl: z.string().nullable() });
export const PortalResponseSchema = z.object({ portalUrl: z.string().nullable() });
