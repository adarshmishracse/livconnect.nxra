import { api, type UploadFile } from '../lib/api';

export const filesService = {
  upload: (file: UploadFile) => api.upload(file),
};
