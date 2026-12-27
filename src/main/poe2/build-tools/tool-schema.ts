export type Field =
  | {
      type: 'string' | 'integer' | 'number' | 'boolean'
      description: string
      enum?: readonly string[]
    }
  | { type: 'array'; description: string; items: Field | ObjectSchema }
export type ObjectSchema = {
  type: 'object'
  properties: Record<string, Field>
  required: string[]
  additionalProperties: false
}

export const text = (description: string): Field => ({ type: 'string', description })
export const object = (
  properties: Record<string, Field>,
  required: string[] = []
): ObjectSchema => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false
})
