export const EXTENSION_API_VERSION = 2

export type ExtensionApiVersionInfo = {
  version: number
  stable: boolean
}

export function getExtensionApiVersion(): ExtensionApiVersionInfo {
  return { version: EXTENSION_API_VERSION, stable: true }
}
