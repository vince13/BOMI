import { Controller, Get, Header, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { ApiException } from "./api-exception";
import {
  localRecruitmentObjectDir,
  readLocalRecruitmentDownloadToken,
  readLocalRecruitmentObject,
} from "../modules/recruitment/application/recruitment-local-storage";

/** Disposable local CV retrieval. Disabled in production and when no local object dir is set. */
@Controller("api/v1/recruitment/local-objects")
export class RecruitmentLocalObjectsController {
  @Get(":token")
  @Header("cache-control", "no-store")
  async download(@Param("token") token: string, @Res() response: Response) {
    if (!localRecruitmentObjectDir()) {
      throw new ApiException(404, "not_found", "Document was not found.");
    }
    const { objectKey } = readLocalRecruitmentDownloadToken(token);
    const bytes = await readLocalRecruitmentObject(objectKey);
    response.setHeader("content-type", "application/octet-stream");
    response.setHeader("x-content-type-options", "nosniff");
    response.send(bytes);
  }
}
