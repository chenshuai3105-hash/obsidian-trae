/* eslint-disable @typescript-eslint/no-non-null-assertion */

import { computeDiff, DiffLine } from '../src/utils/diff';

function summarize(diff: DiffLine[]): string {
  return diff.map(l => `${l.type === 'add' ? '+' : l.type === 'remove' ? '-' : ' '} ${l.content}`).join('\n');
}

describe('computeDiff', () => {

  // --- 完全相等 ---
  it('returns all "equal" when texts are identical', () => {
    const result = computeDiff('hello\nworld', 'hello\nworld');
    expect(result.every(l => l.type === 'equal')).toBe(true);
    expect(result).toHaveLength(2);
  });

  // --- 单行相同 ---
  it('handles single identical line', () => {
    const result = computeDiff('hello', 'hello');
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('equal');
    expect(result[0].oldLineNum).toBe(1);
    expect(result[0].newLineNum).toBe(1);
  });

  // --- 完全新增 ---
  it('marks all lines as "add" when original is empty', () => {
    const result = computeDiff('', 'line1\nline2');
    expect(result.every(l => l.type === 'add')).toBe(true);
    expect(result).toHaveLength(2);
    expect(result[0].oldLineNum).toBeNull();
    expect(result[0].newLineNum).toBe(1);
  });

  // --- 完全删除 ---
  it('marks all lines as "remove" when new text is empty', () => {
    const result = computeDiff('line1\nline2', '');
    expect(result.every(l => l.type === 'remove')).toBe(true);
    expect(result).toHaveLength(2);
    expect(result[0].oldLineNum).toBe(1);
    expect(result[0].newLineNum).toBeNull();
  });

  // --- 新增一行 ---
  it('detects a single added line', () => {
    const result = computeDiff('keep', 'keep\nnewline');
    expect(result).toHaveLength(2);
    expect(result[0].type).toBe('equal');
    expect(result[1].type).toBe('add');
    expect(result[1].content).toBe('newline');
  });

  // --- 删除一行 ---
  it('detects a single removed line', () => {
    const result = computeDiff('keep\ngone', 'keep');
    expect(result).toHaveLength(2);
    expect(result[0].type).toBe('equal');
    expect(result[1].type).toBe('remove');
    expect(result[1].content).toBe('gone');
  });

  // --- 混合改动 ---
  it('detects mixed add/remove/equal', () => {
    const oldText = 'a\nb\nc\nd';
    const newText = 'a\nx\nc\ny';
    const result = computeDiff(oldText, newText);

    const summary = summarize(result);
    expect(summary).toContain(' a');
    expect(summary).toContain('- b');
    expect(summary).toContain('+ x');
    expect(summary).toContain(' c');
    expect(summary).toContain('- d');
    expect(summary).toContain('+ y');
  });

  // --- 行号追踪 ---
  it('tracks correct line numbers', () => {
    const result = computeDiff('line1\nline2\nline3', 'line1\nmodified\nline3');

    const equalLine = result.find(l => l.type === 'equal' && l.content === 'line1')!;
    expect(equalLine.oldLineNum).toBe(1);
    expect(equalLine.newLineNum).toBe(1);

    const removedLine = result.find(l => l.type === 'remove')!;
    expect(removedLine.oldLineNum).toBe(2);
    expect(removedLine.newLineNum).toBeNull();

    const addedLine = result.find(l => l.type === 'add')!;
    expect(addedLine.oldLineNum).toBeNull();
    expect(addedLine.newLineNum).toBe(2);
  });

  // --- 头部新增 ---
  it('detects lines added at the beginning', () => {
    const result = computeDiff('old', 'new\nold');
    expect(result).toHaveLength(2);
    expect(result[0].type).toBe('add');
    expect(result[0].content).toBe('new');
    expect(result[1].type).toBe('equal');
  });

  // --- 空字符串输入 ---
  it('handles both empty strings', () => {
    const result = computeDiff('', '');
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('add');
    expect(result[0].content).toBe('');
  });

  // --- 行首空格保留 ---
  it('preserves leading/trailing whitespace in lines', () => {
    const result = computeDiff('  indent', '- dash');
    expect(result).toHaveLength(2);
    expect(result[0].type).toBe('remove');
    expect(result[0].content).toBe('  indent');
    expect(result[1].type).toBe('add');
    expect(result[1].content).toBe('- dash');
  });

  // --- 多行完全替换 ---
  it('handles complete replacement of all lines', () => {
    const oldText = 'old1\nold2\nold3';
    const newText = 'new1\nnew2\nnew3\nnew4';
    const result = computeDiff(oldText, newText);

    const adds = result.filter(l => l.type === 'add');
    const removes = result.filter(l => l.type === 'remove');
    expect(adds).toHaveLength(4);
    expect(removes).toHaveLength(3);
  });

  // --- 复杂交错 ---
  it('handles complex interleaved changes', () => {
    const oldText = 'def\nghi\njkl\nmno';
    const newText = 'abc\ndef\njkl\npqr';
    const result = computeDiff(oldText, newText);

    const summary = summarize(result);
    expect(summary).toContain('+ abc');
    expect(summary).toContain(' def');
    expect(summary).toContain('- ghi');
    expect(summary).toContain(' jkl');
    expect(summary).toContain('- mno');
    expect(summary).toContain('+ pqr');
  });
});
