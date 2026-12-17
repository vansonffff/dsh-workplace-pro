/** Load the published browser factories in jsdom with the same shared React modules. */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import * as clientStore from '@deepseek-ai/dsh-client-store'
import * as react from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import * as reactDom from 'react-dom'

const name = '@deepseek-ai/dsh-client-ui-primitives'
const platform = new Map<string, unknown>([
  ['@deepseek-ai/dsh-client-store', clientStore],
  ['react', react],
  ['react/jsx-runtime', jsxRuntime],
  ['react-dom', reactDom],
])
const chunks = new Map<string, unknown>()
let primitives: typeof import('@deepseek-ai/dsh-client-ui-primitives/client') | undefined

function requireShared(id: string): unknown {
  if (chunks.has(id)) return chunks.get(id)
  if (platform.has(id)) return platform.get(id)
  throw new Error(`Unknown DSH client module: ${id}`)
}

const source = readFileSync(createRequire(import.meta.url).resolve(`${name}/client`), 'utf8')
const loadModule = ({ id, chunk, factory }: {
  id: string
  chunk?: string
  factory: (require: typeof requireShared) => unknown
}) => {
  if (id !== name) throw new Error(`Unexpected DSH client bundle: ${id}`)
  const value = factory(requireShared)
  if (chunk !== undefined) chunks.set(`./${chunk}`, value)
  else primitives = value as typeof primitives
}

const previousLoader = Object.getOwnPropertyDescriptor(window, '__ModuleLoader__')
Object.defineProperty(window, '__ModuleLoader__', { configurable: true, value: { load: loadModule } })
try {
  new Function(source)()
} finally {
  if (previousLoader === undefined) Reflect.deleteProperty(window, '__ModuleLoader__')
  else Object.defineProperty(window, '__ModuleLoader__', previousLoader)
}
if (primitives === undefined) throw new Error(`DSH client bundle did not register: ${name}`)

export const {
  Button, FileTypeIcon, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular,
  IconCloseOutlineRegular, IconCompareSplitOutlineRegular, IconCopyOutlineRegular,
  IconDownloadOutlineRegular, IconEllipsisOutlineRegular, IconFlatListOutlineRegular,
  IconFolderOpenOutlineRegular, IconFolderOpenRegular, IconFullscreenOutlineRegular,
  IconLinkOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular,
  IconRightUpOutlineRegular, IconSearchOutlineRegular, IconSettingsOutlineRegular,
  IconTrashOutlineRegular, IconWarningOutlineRegular, IconWorkspaceTreeOutlineRegular,
  Menu, Switch, Tag, Tooltip, classifyFileType, fileSizeText, writeClipboard,
} = primitives
