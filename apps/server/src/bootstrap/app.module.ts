import { Module } from "@nestjs/common";
import { APP_FILTER, APP_INTERCEPTOR } from "@nestjs/core";
import { ApiExceptionFilter } from "../api/api-exception.filter";
import { AppsController } from "../api/apps.controller";
import { MomentsController } from "../api/moments.controller";
import { MomentsPublicController } from "../api/moments-public.controller";
import { MomentsStorefrontController } from "../api/moments-storefront.controller";
import {
  AppDeploymentController,
  AppsPlacementsController,
} from "../api/apps-placements.controller";
import { AuditController } from "../api/audit.controller";
import { BusinessControlController } from "../api/business-control.controller";
import { CommerceController } from "../api/commerce.controller";
import { CommercePaymentWebhookController } from "../api/commerce-payment-webhook.controller";
import { AuthController } from "../api/auth.controller";
import { BusinessActivationController } from "../api/business-activation.controller";
import { EvidenceController } from "../api/evidence.controller";
import { FoodAndBeverageController } from "../api/food-and-beverage.controller";
import { FormsController } from "../api/forms.controller";
import { FormsPublicController } from "../api/forms-public.controller";
import { HospitalityController } from "../api/hospitality.controller";
import { ConstructionController } from "../api/construction.controller";
import { AiController } from "../api/ai.controller";
import { HealthController } from "../api/health.controller";
import { OnboardingController } from "../api/onboarding.controller";
import { OperationalReadController } from "../api/operational-read.controller";
import { ReportingOperationalController } from "../api/reporting-operational.controller";
import { RecruitmentController } from "../api/recruitment.controller";
import { RecruitmentLocalObjectsController } from "../api/recruitment-local-objects.controller";
import { RecruitmentPublicController } from "../api/recruitment-public.controller";
import { StorefrontPublicController } from "../api/storefront-public.controller";
import { OrganisationController } from "../api/organisation.controller";
import { WorkflowController } from "../api/workflow.controller";
import { WorkforceController } from "../api/workforce.controller";
import { AuthorisedRequestRunner } from "../infrastructure/database/authorised-request-runner";
import { DatabasePool } from "../infrastructure/database/database-pool";
import { AiTaskWorkerDatabasePool } from "../infrastructure/database/ai-task-worker-database-pool";
import { MediaMaintenanceDatabasePool } from "../infrastructure/database/media-maintenance-database-pool";
import { PaymentWebhookDatabasePool } from "../infrastructure/database/payment-webhook-database-pool";
import { PaymentWebhookRequestRunner } from "../infrastructure/database/payment-webhook-request-runner";
import { PublicRequestRunner } from "../infrastructure/database/public-request-runner";
import { StorefrontRequestRunner } from "../infrastructure/storefront/storefront-request-runner";
import { StorefrontSecurityMaintenanceService } from "../infrastructure/storefront/storefront-security-maintenance.service";
import { AiTaskWorkerService } from "../infrastructure/workers/ai-task-worker.service";
import { AiScheduleRunnerService } from "../infrastructure/workers/ai-schedule-runner.service";
import { EvidenceR2Service } from "../modules/evidence/application/evidence-r2.service";
import { HttpLoggingInterceptor } from "../infrastructure/observability/http-logging.interceptor";
@Module({
  controllers: [
    HealthController,
    AuthController,
    BusinessActivationController,
    OrganisationController,
    OperationalReadController,
    ReportingOperationalController,
    WorkforceController,
    WorkflowController,
    EvidenceController,
    AuditController,
    AppsController,
    MomentsController,
    MomentsPublicController,
    MomentsStorefrontController,
    AppsPlacementsController,
    AppDeploymentController,
    BusinessControlController,
    FoodAndBeverageController,
    HospitalityController,
    ConstructionController,
    AiController,
    OnboardingController,
    FormsController,
    FormsPublicController,
    CommerceController,
    CommercePaymentWebhookController,
    StorefrontPublicController,
    RecruitmentController,
    RecruitmentLocalObjectsController,
    RecruitmentPublicController,
  ],
  providers: [
    DatabasePool,
    AiTaskWorkerDatabasePool,
    MediaMaintenanceDatabasePool,
    AuthorisedRequestRunner,
    PublicRequestRunner,
    PaymentWebhookDatabasePool,
    PaymentWebhookRequestRunner,
    StorefrontRequestRunner,
    StorefrontSecurityMaintenanceService,
    AiTaskWorkerService,
    AiScheduleRunnerService,
    EvidenceR2Service,
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: HttpLoggingInterceptor },
  ],
})
export class AppModule {}
