import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

/**
 * A transitive dependency forced past what its parent asks for is held there by
 * `overrides` in package.json. The override is only real if the lockfile follows
 * it, and only maintainable if the reason is written down, so it can be removed
 * once the parent catches up. See docs/contributing/development.md.
 */

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const readJson = file => JSON.parse(readFileSync(join(repoRoot, file), 'utf-8'))

const overrides = readJson('package.json').overrides ?? {}

/** The major version a range such as `^8.0.2` starts at. */
const majorOf = range => Number(/(\d+)\./.exec(range)?.[1])

/** Every version of a package the lockfile installs, at any depth. */
function lockedVersions(name) {
  const { packages } = readJson('package-lock.json')
  return Object.entries(packages)
    .filter(([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`))
    .map(([, entry]) => entry.version)
}

describe('dependency overrides', () => {
  it('forces tar to 8, the first major without the high-severity advisories', () => {
    expect(majorOf(overrides.tar)).toBe(8)
  })

  it('forces node-gyp to 13, the first version written for tar 8', () => {
    expect(majorOf(overrides['node-gyp'])).toBe(13)
  })

  it('installs every overridden package only at the forced major', () => {
    for (const [name, range] of Object.entries(overrides)) {
      const versions = lockedVersions(name)
      expect(versions.length, `${name} is not in the lockfile`).toBeGreaterThan(0)
      for (const version of versions) {
        expect(majorOf(version), `${name}@${version} is outside the override ${range}`).toBe(majorOf(range))
      }
    }
  })

  it('documents why each package is forced', () => {
    const docs = readFileSync(join(repoRoot, 'docs/contributing/development.md'), 'utf-8')
    const section = docs.split('### Forced versions')[1]?.split(/^##+ /m)[0]

    expect(section, 'development.md has no "Forced versions" section').toBeDefined()

    for (const name of Object.keys(overrides)) {
      expect(section).toContain(`\`${name}\``)
    }
  })
})
