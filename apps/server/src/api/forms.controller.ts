import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  dailyExpenseDateQuerySchema,
  expenseVendorCreateSchema,
  expenseVendorPromoteProcurementSchema,
  formDraftUpdateSchema,
  formInstanceCreateSchema,
  formListQuerySchema,
  formMemberShareSchema,
  formReviewActionSchema,
  formReviewSchema,
  formShareSchema,
  formSubmitSchema,
  formVoidSchema,
  formEvidenceAttachSchema,
  type DailyExpenseDateQuery,
  type ExpenseVendorCreateInput,
  type ExpenseVendorPromoteProcurementInput,
  type FormDraftUpdateInput,
  type FormInstanceCreateInput,
  type FormListQuery,
  type FormMemberShareInput,
  type FormReviewActionInput,
  type FormReviewInput,
  type FormShareInput,
  type FormSubmitInput,
  type FormVoidInput,
  type FormEvidenceAttachInput,
} from "@bomi/validation";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";
import * as forms from "../modules/forms/application/forms";
import { promoteExpenseVendorToProcurementSupplier } from "../modules/forms/application/promote-expense-vendor-procurement";
import {
  attachFormCreatorEmails,
  attachFormDirectoryLabels,
} from "../modules/forms/application/form-creator-emails";
import { buildEligibleFormReviewers } from "../modules/forms/application/form-eligible-reviewers";
import { attachFormActorHints } from "../modules/forms/application/form-actor-hints";
import { supabaseDirectoryUsers } from "../infrastructure/auth/supabase-admin-directory";

@ApiTags("forms")
@ApiBearerAuth()
@Controller("api/v1/forms")
@UseGuards(AuthGuard)
export class FormsController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("templates")
  async templates(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => forms.listTemplates(client));
  }

  @Get("vendors")
  async vendors(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => forms.listExpenseVendors(client));
  }

  @Post("vendors")
  @HttpCode(201)
  async saveVendor(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(expenseVendorCreateSchema)) body: ExpenseVendorCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      forms.saveExpenseVendor(client, body),
    );
  }

  @Post("vendors/:vendorId/promote-procurement-supplier")
  @HttpCode(200)
  async promoteVendorToProcurementSupplier(
    @Req() request: RequestLike,
    @Param("vendorId") vendorId: string,
    @Body(new ZodValidationPipe(expenseVendorPromoteProcurementSchema))
    body: ExpenseVendorPromoteProcurementInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      promoteExpenseVendorToProcurementSupplier(client, vendorId, body),
    );
  }

  @Get("daily-expense/date")
  async dailyExpenseForDate(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(dailyExpenseDateQuerySchema)) query: DailyExpenseDateQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const existing = await forms.findDailyExpenseForDate(client, query.purchaseDate);
      return existing
        ? { exists: true as const, ...existing }
        : { exists: false as const, id: null, status: null, revision: null };
    });
  }

  @Get()
  async list(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(formListQuerySchema)) query: FormListQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const rows = await forms.listForms(client, query);
      await attachFormCreatorEmails(rows);
      return attachFormActorHints(client, rows);
    });
  }

  @Post()
  @HttpCode(201)
  async create(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(formInstanceCreateSchema)) body: FormInstanceCreateInput,
  ) {
    const created = await this.runner.withSession(request, async ({ client }) =>
      forms.createForm(client, body),
    );
    return attachFormCreatorEmails(created);
  }

  @Get("teammates")
  async teammates(@Req() request: RequestLike) {
    const rows = await this.runner.withSession(request, async ({ client }) =>
      forms.listTeammates(client),
    );
    return attachFormDirectoryLabels(rows);
  }

  @Get(":id/document-links")
  async documentLinks(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      forms.getFormDocumentLinks(client, id),
    );
  }

  @Post(":id/post-canonical")
  @HttpCode(200)
  async postCanonical(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formSubmitSchema.pick({ expectedRevision: true })))
    body: { expectedRevision: number },
  ) {
    const updated = await this.runner.withSession(request, async ({ client }) => {
      const form = await forms.getForm(client, id);
      if (form.revision !== body.expectedRevision) {
        throw new ApiException(409, "form_conflict", "Form revision conflict; reload and retry.");
      }
      return forms.retryCanonicalPosting(client, id);
    });
    return attachFormCreatorEmails(updated);
  }

  @Get(":id/attachments")
  async attachments(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      forms.listFormAttachments(client, id),
    );
  }

  @Post(":id/attachments")
  @HttpCode(201)
  async attachEvidence(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formEvidenceAttachSchema)) body: FormEvidenceAttachInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      forms.attachEvidenceToForm(client, id, body),
    );
  }

  @Get(":id/eligible-reviewers")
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
      return buildEligibleFormReviewers(client, id, byUserAccountId);
    });
  }

  @Get(":id")
  async get(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const form = await forms.getForm(client, id);
      await attachFormCreatorEmails(form);
      return attachFormActorHints(client, form);
    });
  }

  @Get(":id/members")
  async members(@Req() request: RequestLike, @Param("id") id: string) {
    const rows = await this.runner.withSession(request, async ({ client }) =>
      forms.listFormMembers(client, id),
    );
    return attachFormDirectoryLabels(rows);
  }

  @Post(":id/members")
  @HttpCode(201)
  async shareWithMembers(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formMemberShareSchema)) body: FormMemberShareInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      forms.shareFormWithMembers(client, id, body),
    );
  }

  @Post(":id/members/remove")
  @HttpCode(200)
  async removeMembers(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formMemberShareSchema)) body: FormMemberShareInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      forms.removeFormMembers(client, id, body),
    );
  }

  @Patch(":id")
  async updateDraft(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formDraftUpdateSchema)) body: FormDraftUpdateInput,
  ) {
    const updated = await this.runner.withSession(request, async ({ client }) =>
      forms.updateDraft(client, id, body),
    );
    return attachFormCreatorEmails(updated);
  }

  @Post(":id/submit")
  @HttpCode(200)
  async submit(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formSubmitSchema)) body: FormSubmitInput,
  ) {
    const submitted = await this.runner.withSession(request, async ({ client }) =>
      forms.submitForm(client, id, body),
    );
    return attachFormCreatorEmails(submitted);
  }

  @Post(":id/review")
  @HttpCode(200)
  async review(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formReviewSchema)) body: FormReviewInput,
  ) {
    const reviewed = await this.runner.withSession(request, async ({ client }) =>
      forms.reviewForm(client, id, body),
    );
    return attachFormCreatorEmails(reviewed);
  }

  private async decide(
    request: RequestLike,
    id: string,
    decision: "approve" | "reject" | "request-clarification",
    body: FormReviewActionInput,
  ) {
    if (decision !== "approve" && !body.reason?.trim()) {
      throw new ApiException(
        400,
        "form_validation",
        "Reason is required for reject and clarification.",
      );
    }
    const reviewed = await this.runner.withSession(request, async ({ client }) =>
      forms.reviewForm(client, id, {
        expectedRevision: body.expectedRevision,
        decision,
        reason: body.reason,
      }),
    );
    return attachFormCreatorEmails(reviewed);
  }

  @Post(":id/approve")
  @HttpCode(200)
  async approve(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formReviewActionSchema)) body: FormReviewActionInput,
  ) {
    return this.decide(request, id, "approve", body);
  }

  @Post(":id/reject")
  @HttpCode(200)
  async reject(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formReviewActionSchema)) body: FormReviewActionInput,
  ) {
    return this.decide(request, id, "reject", body);
  }

  @Post(":id/request-clarification")
  @HttpCode(200)
  async clarification(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formReviewActionSchema)) body: FormReviewActionInput,
  ) {
    return this.decide(request, id, "request-clarification", body);
  }

  @Post(":id/void")
  @HttpCode(200)
  async voidForm(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formVoidSchema)) body: FormVoidInput,
  ) {
    const voided = await this.runner.withSession(request, async ({ client }) =>
      forms.voidForm(client, id, body),
    );
    return attachFormCreatorEmails(voided);
  }

  @Post(":id/share")
  @HttpCode(201)
  async share(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(formShareSchema)) body: FormShareInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      forms.shareForm(client, id, body),
    );
  }
}
