import 'reflect-metadata';

import * as assert from 'assert';

import { RelativeReferenceLocator } from '../domain/namespace/RelativeReferenceLocator';

const locator = new RelativeReferenceLocator();

function apply(text: string, oldFqcn: string, newFqcn: string): string {
  const references = locator.execute({ text, oldFqcn, newFqcn });
  return [...references].reverse().reduce(
    (result, { start, end, replacement }) => result.slice(0, start) + replacement + result.slice(end),
    text,
  );
}

const OLD = 'App\\Domain\\Secao\\Tributos';
const RENAMED = 'App\\Domain\\Secao\\Impostos';

/**
 * https://github.com/rejmann/php-namespace-refactor/issues/100
 *
 * A class referenced by a partially qualified name (`new Secao\Tributos()`)
 * contains neither its FQCN nor its bare short name, so renaming or moving
 * it left those references untouched.
 */
suite('RelativeReferenceLocator', () => {
  test('renames a reference relative to an imported parent namespace', () => {
    const text = '<?php\n\nnamespace App\\Http;\n\nuse App\\Domain\\Secao;\n\nnew Secao\\Tributos();\n';
    assert.strictEqual(
      apply(text, OLD, RENAMED),
      '<?php\n\nnamespace App\\Http;\n\nuse App\\Domain\\Secao;\n\nnew Secao\\Impostos();\n',
    );
  });

  test('renames a reference relative to an aliased parent namespace', () => {
    const text = '<?php\n\nnamespace App\\Http;\n\nuse App\\Domain\\Secao as S;\n\nnew S\\Tributos();\n';
    assert.strictEqual(
      apply(text, OLD, RENAMED),
      '<?php\n\nnamespace App\\Http;\n\nuse App\\Domain\\Secao as S;\n\nnew S\\Impostos();\n',
    );
  });

  test('renames a reference relative to an imported namespace with a leading backslash', () => {
    const text = '<?php\n\nnamespace App\\Http;\n\nuse \\App\\Domain\\Secao;\n\nnew Secao\\Tributos();\n';
    assert.strictEqual(
      apply(text, OLD, RENAMED),
      '<?php\n\nnamespace App\\Http;\n\nuse \\App\\Domain\\Secao;\n\nnew Secao\\Impostos();\n',
    );
  });

  test('renames a reference relative to the file\'s own parent namespace', () => {
    const text = '<?php\n\nnamespace App\\Domain;\n\nnew Secao\\Tributos();\nSecao\\Tributos::class;\n';
    assert.strictEqual(
      apply(text, OLD, RENAMED),
      '<?php\n\nnamespace App\\Domain;\n\nnew Secao\\Impostos();\nSecao\\Impostos::class;\n',
    );
  });

  test('uses the new fully qualified name when the class moved out of the imported namespace', () => {
    const text = '<?php\n\nnamespace App\\Http;\n\nuse App\\Domain\\Secao;\n\nnew Secao\\Tributos();\n';
    assert.strictEqual(
      apply(text, OLD, 'App\\Fiscal\\Tributos'),
      '<?php\n\nnamespace App\\Http;\n\nuse App\\Domain\\Secao;\n\nnew \\App\\Fiscal\\Tributos();\n',
    );
  });

  test('keeps the reference relative when the class moved within the imported namespace', () => {
    const text = '<?php\n\nnamespace App\\Http;\n\nuse App\\Domain;\n\nnew Domain\\Secao\\Tributos();\n';
    assert.strictEqual(
      apply(text, OLD, 'App\\Domain\\Fiscal\\Tributos'),
      '<?php\n\nnamespace App\\Http;\n\nuse App\\Domain;\n\nnew Domain\\Fiscal\\Tributos();\n',
    );
  });

  test('does not touch a longer name that merely ends with the relative name', () => {
    const text = '<?php\n\nnamespace App\\Http;\n\nuse App\\Domain\\Secao;\n\nnew Outro\\Secao\\Tributos();\nnew \\Secao\\Tributos();\nnew Secao\\TributosX();\n';
    assert.strictEqual(apply(text, OLD, RENAMED), text);
  });

  test('does not touch the fully qualified name nor the short name', () => {
    const text = '<?php\n\nnamespace App\\Domain\\Secao;\n\nuse App\\Domain\\Secao\\Tributos;\n\nnew Tributos();\n';
    assert.deepStrictEqual(locator.execute({ text, oldFqcn: OLD, newFqcn: RENAMED }), []);
  });

  test('ignores imports that are not a parent namespace of the class', () => {
    const text = '<?php\n\nnamespace App\\Http;\n\nuse App\\Other\\Secao;\n\nnew Secao\\Tributos();\n';
    assert.deepStrictEqual(locator.execute({ text, oldFqcn: OLD, newFqcn: RENAMED }), []);
  });
});
