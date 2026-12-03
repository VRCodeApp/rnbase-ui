import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "export interface AvatarRootContext",
        `export interface AvatarRootContext {
  imageLoadingStatus: ImageLoadingStatus;
  setImageLoadingStatus: React.Dispatch<React.SetStateAction<ImageLoadingStatus>>;
  setPreviewOwner: React.Dispatch<React.SetStateAction<object | null>>;
}`,
      );
    });
  },
});
