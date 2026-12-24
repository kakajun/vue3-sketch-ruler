import type {
  JSONSchema,
  JSONSchemaType,
  PluginToolContext,
  PluginToolDefinition,
  PluginToolValidationIssue
} from '../types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function matchesType(value: unknown, type: JSONSchemaType): boolean {
  switch (type) {
    case 'object':
      return isRecord(value)
    case 'array':
      return Array.isArray(value)
    case 'string':
      return typeof value === 'string'
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value)
    case 'boolean':
      return typeof value === 'boolean'
    case 'null':
      return value === null
  }
}

function describeType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

function isEqualValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) {
    try {
      return JSON.stringify(a) === JSON.stringify(b)
    } catch {
      return false
    }
  }
  return false
}

/** 缺省工具参数时补全为空对象 schema，保证返回给 AI 的描述结构稳定 */
export function normalizeToolSchema(schema?: JSONSchema): JSONSchema {
  if (!schema) {
    return { type: 'object', properties: {} }
  }
  return schema
}

/**
 * 轻量校验工具参数（JSON Schema 常用子集）。
 * 返回问题列表，空数组表示通过。
 */
export function validateToolArguments(
  schema: JSONSchema | undefined,
  value: unknown,
  path = '$'
): PluginToolValidationIssue[] {
  if (!schema) return []
  const issues: PluginToolValidationIssue[] = []

  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type]
    if (!types.some((type) => matchesType(value, type))) {
      issues.push({
        path,
        message: `expected ${types.join(' | ')}, received ${describeType(value)}`
      })
      return issues
    }
  }

  if (schema.enum && !schema.enum.some((item) => isEqualValue(item, value))) {
    issues.push({
      path,
      message: `must be one of: ${schema.enum.map((item) => JSON.stringify(item)).join(', ')}`
    })
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      issues.push({ path, message: `must be at least ${schema.minLength} characters` })
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      issues.push({ path, message: `must be at most ${schema.maxLength} characters` })
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      issues.push({ path, message: `must be >= ${schema.minimum}` })
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      issues.push({ path, message: `must be <= ${schema.maximum}` })
    }
  }

  if (Array.isArray(value) && schema.items) {
    value.forEach((item, index) => {
      issues.push(...validateToolArguments(schema.items, item, `${path}[${index}]`))
    })
  }

  if (isRecord(value)) {
    for (const key of schema.required ?? []) {
      if (value[key] === undefined) {
        issues.push({ path: `${path}.${key}`, message: 'is required' })
      }
    }

    for (const [key, propertySchema] of Object.entries(schema.properties ?? {})) {
      if (value[key] !== undefined) {
        issues.push(...validateToolArguments(propertySchema, value[key], `${path}.${key}`))
      }
    }

    if (schema.additionalProperties !== undefined && schema.additionalProperties !== true) {
      const knownKeys = new Set(Object.keys(schema.properties ?? {}))
      for (const [key, propertyValue] of Object.entries(value)) {
        if (knownKeys.has(key) || propertyValue === undefined) continue
        if (schema.additionalProperties === false) {
          issues.push({ path: `${path}.${key}`, message: 'is not allowed' })
        } else {
          issues.push(
            ...validateToolArguments(schema.additionalProperties, propertyValue, `${path}.${key}`)
          )
        }
      }
    }
  }

  return issues
}

/** 辅助函数：创建带参数/返回值类型推断的 AI 插件工具 */
export function defineTool<
  TArgs extends Record<string, unknown> = Record<string, unknown>,
  TResult = unknown
>(
  tool: Omit<PluginToolDefinition, 'handler'> & {
    handler: (args: TArgs, ctx: PluginToolContext) => TResult | Promise<TResult>
  }
): PluginToolDefinition {
  return tool as unknown as PluginToolDefinition
}
