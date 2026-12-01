// Global declarations for Google APIs & Google Picker
declare namespace google {
  namespace picker {
    enum Action {
      CANCEL = 'cancel',
      PICKED = 'picked'
    }

    enum ViewId {
      DOCS = 'all',
      DOCS_IMAGES = 'docs-images',
      DOCS_VIDEOS = 'docs-videos',
      FOLDERS = 'folders',
      PRESENTATIONS = 'presentations',
      SPREADSHEETS = 'spreadsheets'
    }

    class DocsView {
      constructor(viewId?: ViewId);
      setIncludeFolders(include: boolean): DocsView;
      setSelectFolderEnabled(enabled: boolean): DocsView;
      setMimeTypes(mimeTypes: string): DocsView;
    }

    class PickerBuilder {
      constructor();
      addView(view: ViewId | DocsView): PickerBuilder;
      addViewGroup(viewGroup: unknown): PickerBuilder;
      setOAuthToken(token: string): PickerBuilder;
      setDeveloperKey(key: string): PickerBuilder;
      setCallback(callback: (data: PickerResponse) => void): PickerBuilder;
      setOrigin(origin: string): PickerBuilder;
      setTitle(title: string): PickerBuilder;
      enableFeature(feature: unknown): PickerBuilder;
      build(): Picker;
    }

    interface Picker {
      setVisible(visible: boolean): void;
      dispose(): void;
    }

    interface PickerDoc {
      id: string;
      name: string;
      mimeType: string;
      url: string;
      sizeBytes?: number;
      lastEditedUtc?: number;
      iconUrl?: string;
      description?: string;
    }

    interface PickerResponse {
      action: Action;
      docs: PickerDoc[];
    }
  }
}

declare namespace gapi {
  function load(api: string, callbackOrConfig: (() => void) | { callback?: () => void; [key: string]: unknown }): void;
}
