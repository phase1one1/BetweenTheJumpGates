// Draft W0 identifiers. These types do not replace runtime validation.
export type EntityId = string & { readonly __entityId: unique symbol };
export type ContentId = string & { readonly __contentId: unique symbol };

export interface VersionStamp {
  schemaVersion: string;
  contentVersion: string;
  simVersion: string;
}
