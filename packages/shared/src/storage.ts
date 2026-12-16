export type UploadUrl = {
  url: string;
  objectKey: string;
  expiresAt: string;
};

export type ViewUrl = {
  url: string;
  expiresAt: string;
};

export interface PhotoStorage {
  createUploadUrl(input: {
    objectKey: string;
    contentType: string;
  }): Promise<UploadUrl>;
  getViewUrl(input: { objectKey: string }): Promise<ViewUrl>;
}

/** Placeholder until a photo storage provider is selected in Task 5. */
export const unconfiguredPhotoStorage: PhotoStorage = {
  async createUploadUrl() {
    throw new Error("Photo storage has not been configured.");
  },
  async getViewUrl() {
    throw new Error("Photo storage has not been configured.");
  },
};
