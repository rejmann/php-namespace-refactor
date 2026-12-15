import { injectable } from 'tsyringe';

import { NOT_FOLLOWED_BY_NAMESPACE_CHAR, NOT_PRECEDED_BY_NAMESPACE_CHAR } from './PhpPatterns';

interface Props {
  text: string
  oldFqcn: string
  newFqcn: string
}

export interface RelativeReference {
  start: number
  end: number
  replacement: string
}

interface Scope {
  prefix: string
  token: string
}

const USE_STATEMENT_REGEX = /^use\s+\\?([\w\\]+)(?:\s+as\s+(\w+))?\s*;/gm;
const NAMESPACE_REGEX = /^\s*namespace\s+([\w\\]+)\s*;/m;

/**
 * Finds references to a class written as a partially qualified name, i.e.
 * relative to an imported parent namespace (`use App\Domain\Secao;` then
 * `new Secao\Tributos()`) or to the file's own parent namespace
 * (`namespace App\Domain;` then `new Secao\Tributos()`), neither of which
 * contains the class's fully qualified name nor its bare short name.
 * https://github.com/rejmann/php-namespace-refactor/issues/100
 */
@injectable()
export class RelativeReferenceLocator {
  /**
   * Every relative reference to `oldFqcn` in `text`, sorted by position, with
   * its replacement for `newFqcn`: still relative when the class remains
   * under the same namespace, its fully qualified form otherwise. Matches are
   * bounded on both sides, so a longer name ending with the relative one
   * (`Outro\Secao\Tributos`, `\Secao\Tributos`) is left alone.
   */
  public execute({ text, oldFqcn, newFqcn }: Props): RelativeReference[] {
    const references: RelativeReference[] = [];
    const seen = new Set<string>();

    for (const { prefix, token } of this.scopes(text)) {
      const rest = this.relativeTo(oldFqcn, prefix);
      if (rest === null) {
        continue;
      }

      const oldName = this.join(token, rest);
      // A bare short name is no relative reference to a namespace.
      if (!oldName.includes('\\') || seen.has(oldName)) {
        continue;
      }
      seen.add(oldName);

      const newRest = this.relativeTo(newFqcn, prefix);
      const newName = newRest === null ? `\\${newFqcn}` : this.join(token, newRest);
      if (newName === oldName) {
        continue;
      }

      const regex = new RegExp(
        `${NOT_PRECEDED_BY_NAMESPACE_CHAR}${this.escapeRegex(oldName)}${NOT_FOLLOWED_BY_NAMESPACE_CHAR}`,
        'g',
      );
      for (const match of text.matchAll(regex)) {
        references.push({ start: match.index, end: match.index + match[0].length, replacement: newName });
      }
    }

    return references.sort((a, b) => a.start - b.start);
  }

  private escapeRegex(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private join(token: string, rest: string): string {
    return token === '' ? rest : `${token}\\${rest}`;
  }

  private relativeTo(fqcn: string, prefix: string): string | null {
    return fqcn.startsWith(`${prefix}\\`) ? fqcn.slice(prefix.length + 1) : null;
  }

  /**
   * Namespaces the file can resolve relative names against, in PHP's order:
   * its imports (`token` being the alias or the last segment), then its own
   * namespace (empty `token`).
   */
  private scopes(text: string): Scope[] {
    const scopes: Scope[] = [...text.matchAll(USE_STATEMENT_REGEX)].map(([, name, alias]) => ({
      prefix: name,
      token: alias ?? name.split('\\').pop() ?? name,
    }));

    const namespace = NAMESPACE_REGEX.exec(text);
    if (namespace) {
      scopes.push({ prefix: namespace[1], token: '' });
    }

    return scopes;
  }
}
