export type StickySettingKey =
  | 'w'
  | 'h'
  | 'fit'
  | 'scale'
  | 'fps'
  | 'projectDurationSec'
  | 'trim'
  | 'trimStart'
  | 'trimEnd'
  | 'mirror'
  | 'lay'
  | 'fmt'
  | 'qual'
  | 'zoom';

/**
 * In-memory session-only tracker for the right-hand conversion/edit panel settings.
 * Ensures settings never get overwritten or reset across subsequent file uploads
 * until the user changes them manually or refreshes the page.
 */
export class SessionStickyTracker {
  private editedFields = new Set<StickySettingKey>();
  private initialFileToken: unknown = null;
  private lockedAfterFirstFile = false;
  private programmaticDepth = 0;

  /** Marks a field as manually edited by the user (ignored during programmatic sync). */
  markUserEdited(key: StickySettingKey): void {
    if (this.programmaticDepth > 0) return;
    this.editedFields.add(key);
  }

  hasUserEdited(key: StickySettingKey): boolean {
    return this.editedFields.has(key);
  }

  /**
   * Registers the start of a new file upload/load in the converter studio.
   * The first file in the session may populate untouched dimension/FPS/trimEnd/zoom fields;
   * every subsequent file in the same session keeps ALL panel settings untouched.
   */
  beginFileLoad(fileToken: unknown): void {
    if (!fileToken) return;
    if (this.initialFileToken === null) {
      this.initialFileToken = fileToken;
    } else if (this.initialFileToken !== fileToken) {
      this.lockedAfterFirstFile = true;
    }
  }

  /**
   * Returns true ONLY if auto-populating `key` from `fileToken` metadata is allowed:
   * - only for the initial file load of this page session (including its async VAP pass), AND
   * - only if the user has not already edited `key` manually.
   */
  shouldAutoPopulate(key: StickySettingKey, fileToken?: unknown): boolean {
    if (this.editedFields.has(key)) return false;
    if (this.lockedAfterFirstFile) return false;
    if (this.initialFileToken !== null && fileToken && fileToken !== this.initialFileToken) {
      this.lockedAfterFirstFile = true;
      return false;
    }
    return true;
  }

  /** Runs a programmatic DOM write without marking fields as user-edited. */
  runProgrammatic(fn: () => void): void {
    this.programmaticDepth++;
    try {
      fn();
    } finally {
      this.programmaticDepth = Math.max(0, this.programmaticDepth - 1);
    }
  }

  isLockedForSubsequentFiles(): boolean {
    return this.lockedAfterFirstFile;
  }
}
