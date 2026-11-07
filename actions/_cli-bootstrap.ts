import { registerFileUploadProvider } from "@agent-native/core/file-upload";
import { registerLabs } from "@agent-native/core/labs";
import { CREATIVE_CONTEXT_LIBRARY_LAB } from "@agent-native/creative-context";

import { s3FileUploadProvider } from "../server/lib/s3-upload-provider.js";

registerFileUploadProvider(s3FileUploadProvider);
registerLabs([CREATIVE_CONTEXT_LIBRARY_LAB]);
