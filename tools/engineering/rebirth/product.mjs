import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export function product(path) {
  if (!process.env.TISYA_PRODUCT) throw Error('TISYA_PRODUCT required')
  return import(pathToFileURL(resolve(process.env.TISYA_PRODUCT, path)))
}
