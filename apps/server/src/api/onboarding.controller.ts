import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { z } from "zod";
import {
  onboardingActivateSchema,
  onboardingDraftUpdateSchema,
  onboardingReferenceCreateSchema,
  onboardingReviewCreateSchema,
  onboardingRevisionCreateSchema,
  onboardingRevisionUpdateSchema,
  onboardingReviewActionSchema,
  onboardingSaveDraftSchema,
  onboardingSessionCreateSchema,
  onboardingSourceCreateSchema,
  onboardingSubmitSchema,
  onboardingOwnerTransferSchema,
  onboardingTransitionSchema,
  type OnboardingTransitionInput,
  type OnboardingDraftUpdateInput,
  type OnboardingReferenceCreateInput,
  type OnboardingReviewCreateInput,
  type OnboardingReviewActionInput,
  type OnboardingSessionCreateInput,
  type OnboardingSourceCreateInput,
  type OnboardingSubmitInput,
} from "@bomi/validation";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as onboarding from "../modules/onboarding/application/onboarding";
import { buildEligibleOnboardingReviewers } from "../modules/onboarding/application/onboarding-eligible-reviewers";
import { activateOnboardingSession } from "../modules/onboarding/application/onboarding-activation";
import { supabaseDirectoryUsers } from "../infrastructure/auth/supabase-admin-directory";

// BOMI-IMPL-017 WP02 onboarding APIs. AuthGuard; @openAuthorisedSession @RLS @bomi_app; strict @Zod; @nestjs/swagger; @ApiExceptionFilter safe.
// Server-derived tenant+actor; NO client injection; NO canonical create/overwrite; NO activation; append-only submitted+review+source+reference+audit;
// NO-self-approval; existing @permission @workflow.approve/@workflow.submit reuse (NO onboarding.*; NO @authority_limits); transaction + concurrency.
// WP02 only; no frontend; no shared/live; @R9 @RES @not_enforced. .

@ApiTags("onboarding")
@ApiBearerAuth()
@Controller("api/v1/onboarding")
@UseGuards(AuthGuard)
export class OnboardingController {
  // BOMI-IMPL-017 WP02: append-only; no auto-activation; no canonical silent mutation; no-self-approval; strict.
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get()
  async list(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listOnboardingSessions(client),
    );
  }

  @Post()
  @HttpCode(201)
  async create(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(onboardingSessionCreateSchema)) body: OnboardingSessionCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.createOnboardingSession(client, body),
    );
  }

  @Get("canonical/organisations")
  async canonicalOrganisations(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listCanonicalOrganisations(client),
    );
  }

  @Get("canonical/locations")
  async canonicalLocations(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listCanonicalLocations(client),
    );
  }

  @Patch(":id")
  async updateDraft(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingDraftUpdateSchema)) body: OnboardingDraftUpdateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.updateOnboardingDraft(client, id, body),
    );
  }

  @Post(":id/save")
  async save(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingSaveDraftSchema))
    body: { expectedRevision: number; draftContent?: Record<string, unknown> },
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.saveOnboardingDraft(client, id, body.expectedRevision, body.draftContent),
    );
  }

  @Post(":id/submit")
  @HttpCode(201)
  async submit(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingSubmitSchema)) body: OnboardingSubmitInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.submitOnboardingRevision(client, id, body),
    );
  }

  @Get(":id/revisions")
  async revisions(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listOnboardingRevisions(client, id),
    );
  }

  // A-WP02-01 draft revision management; @kind='draft'; no @kind='submitted'; strict; @append-only
  @Post(":id/revisions")
  @HttpCode(201)
  async createDraftRevision(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingRevisionCreateSchema)) body: { content?: Record<string, unknown> },
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.createDraftRevision(client, id, body.content),
    );
  }

  @Patch(":id/revisions/:revisionId")
  async updateDraftRevision(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Param("revisionId") revisionId: string,
    @Body(new ZodValidationPipe(onboardingRevisionUpdateSchema)) body: { content: Record<string, unknown> },
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.updateDraftRevision(client, id, revisionId, body.content),
    );
  }

  @Get(":id/submitted-revisions")
  async submittedRevisions(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listSubmittedRevisions(client, id),
    );
  }

  @Get(":id/eligible-reviewers")
  @ApiOkResponse({
    description:
      "Users with workflow.approve at this session scope (read-only directory labels for submitters).",
  })
  async eligibleReviewers(@Req() request: RequestLike, @Param("id") id: string) {
    const authUsers = await supabaseDirectoryUsers();
    return this.runner.withSession(request, async ({ client }) => {
      const accountRows = await client.query<{ id: string; supabase_user_id: string | null }>(
        `SELECT ua.id::text, ua.supabase_user_id::text
           FROM user_accounts AS ua
           JOIN tenant_memberships AS tm
             ON tm.user_account_id = ua.id
            AND tm.tenant_id = bomi.current_tenant_id()
            AND tm.status = 'active'`,
      );
      const byUserAccountId = new Map<string, { email: string | null; name: string | null }>();
      for (const row of accountRows.rows) {
        const auth = row.supabase_user_id ? authUsers.get(row.supabase_user_id) : undefined;
        byUserAccountId.set(row.id, {
          email: auth?.email ?? null,
          name: auth?.name ?? null,
        });
      }
      return buildEligibleOnboardingReviewers(client, id, byUserAccountId);
    });
  }

  @Get(":id/sources")
  async sources(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listOnboardingSources(client, id),
    );
  }

  @Post(":id/sources")
  @HttpCode(201)
  async addSource(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingSourceCreateSchema)) body: OnboardingSourceCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.addOnboardingSource(client, id, body),
    );
  }

  @Get(":id/references")
  async references(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listOnboardingReferences(client, id),
    );
  }

  @Post(":id/references")
  @HttpCode(201)
  async addReference(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingReferenceCreateSchema))
    body: OnboardingReferenceCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.addOnboardingReference(client, id, body),
    );
  }

  @Get(":id/reviews")
  async reviews(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listOnboardingReviews(client, id),
    );
  }

  @Post(":id/reviews")
  @HttpCode(201)
  async addReview(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingReviewCreateSchema)) body: OnboardingReviewCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.submitOnboardingReview(client, id, body),
    );
  }

  @Post(":id/transition")
  @HttpCode(200)
  async transition(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingTransitionSchema)) body: OnboardingTransitionInput,
  ) {
    return this.runner.withSession(request, async ({ client }) => onboarding.transitionOnboardingSession(client, id, body));
  }

  // WP01 registered review decisions; append-only; no-self; no activation
  @Post(":id/approve")
  @HttpCode(201)
  async approve(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingReviewActionSchema)) body: OnboardingReviewActionInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.submitOnboardingReview(client, id, {
        revisionId: body.revisionId,
        decision: "approve",
        reason: body.reason,
      }),
    );
  }

  @Post(":id/reject")
  @HttpCode(201)
  async reject(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingReviewActionSchema)) body: OnboardingReviewActionInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.submitOnboardingReview(client, id, {
        revisionId: body.revisionId,
        decision: "reject",
        reason: body.reason,
      }),
    );
  }

  @Post(":id/request-clarification")
  @HttpCode(201)
  async requestClarification(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingReviewActionSchema)) body: OnboardingReviewActionInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.submitOnboardingReview(client, id, {
        revisionId: body.revisionId,
        decision: "request-clarification",
        reason: body.reason,
      }),
    );
  }

  @Get(":id/audit")
  async audit(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listOnboardingAudit(client, id),
    );
  }

  @Get(":id/owner-transfers")
  @ApiOkResponse({ description: "Append-only history of session login owner transfers." })
  async ownerTransfers(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.listOnboardingOwnerTransfers(client, id),
    );
  }

  @Post(":id/transfer-owner")
  @HttpCode(200)
  @ApiOkResponse({ description: "Transfer session login owner with audited reason (access admin)." })
  async transferOwner(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingOwnerTransferSchema))
    body: z.infer<typeof onboardingOwnerTransferSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.transferOnboardingSessionOwner(client, id, body),
    );
  }

  @Post(":id/activate")
  @HttpCode(200)
  @ApiOkResponse({ description: "Approved onboarding session activated; canonical org created." })
  async activate(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(onboardingActivateSchema))
    body: z.infer<typeof onboardingActivateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      activateOnboardingSession(client, id, body),
    );
  }

  /** Registered after nested `:id/...` routes so paths like `submitted-revisions` are not captured as `:id`. */
  @Get(":id")
  async get(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      onboarding.getOnboardingSession(client, id),
    );
  }
}
