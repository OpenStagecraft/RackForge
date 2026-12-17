import { Ajv } from 'ajv'
import profileSchema from '../schemas/device-profile.schema.json' with { type: 'json' }
import projectSchema from '../schemas/project.schema.json' with { type: 'json' }
import type { Profile, Project } from './model.ts'

const ajv = new Ajv({allErrors: true, ownProperties: true})
const verifyProfile = ajv.compile<Profile>(profileSchema)
const verifyProject = ajv.compile<Project>(projectSchema)
function parse(text: string): unknown {
  if (text.length > 250_000) throw new Error('JSON exceeds the 250 KB import limit.')
  return JSON.parse(text)
}
export function readProfile(text: string): Profile {
  const data = parse(text)
  if (verifyProfile(data)) return data
  throw new Error(ajv.errorsText(verifyProfile.errors))
}
export function readProject(text: string): Project {
  const data = parse(text)
  if (verifyProject(data)) return data
  throw new Error(ajv.errorsText(verifyProject.errors))
}

export function projectProblem(project: unknown): string | null {
  return verifyProject(project) ? null : ajv.errorsText(verifyProject.errors)
}
