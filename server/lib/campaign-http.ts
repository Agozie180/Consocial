import { isActionContractError } from "@agent-native/core/action";
import { isAttachmentError } from "@agent-native/core/private-blob";
import { ForbiddenError } from "@agent-native/core/sharing";
import { createError } from "h3";

// Binary routes need the same typed failures as the JSON action transport.
// H3 treats a plain Error with statusCode as unhandled and emits a generic 500.
export async function withCampaignHttpErrors<T>(
  operation: () => T | Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ForbiddenError) {
      throw createError({
        statusCode: 403,
        message: "You do not have access to this campaign.",
      });
    }
    if (isActionContractError(error) || isAttachmentError(error)) {
      throw createError({
        statusCode: error.statusCode,
        message: error.message,
        data: { errorCode: error.errorCode, details: error.details },
      });
    }
    throw error;
  }
}
