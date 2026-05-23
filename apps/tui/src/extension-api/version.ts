export const EXTENSION_API_VERSION = 1

export type ExtensionApiVersionInfo = {
  version: number
  stable: boolean
}

export function getExtensionApiVersion(): ExtensionApiVersionInfo {
  return { version: EXTENSION_API_VERSION, stable: true }
}
