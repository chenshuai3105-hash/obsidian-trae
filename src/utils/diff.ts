export type DiffType = 'add' | 'remove' | 'equal';

export interface DiffLine {
  type: DiffType;
  content: string;
  oldLineNum: number | null;
  newLineNum: number | null;
}

function longestCommonSubsequence(a: string[], b: string[]): number[][] {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  return dp;
}

function backtrack(
  a: string[],
  b: string[],
  dp: number[][],
  i: number,
  j: number,
  result: DiffLine[],
  oldStart: number,
  newStart: number
): void {
  if (i === 0 && j === 0) return;

  if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
    backtrack(a, b, dp, i - 1, j - 1, result, oldStart, newStart);
    result.push({
      type: 'equal',
      content: a[i - 1],
      oldLineNum: oldStart + i - 1,
      newLineNum: newStart + j - 1,
    });
  } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
    backtrack(a, b, dp, i, j - 1, result, oldStart, newStart);
    result.push({
      type: 'add',
      content: b[j - 1],
      oldLineNum: null,
      newLineNum: newStart + j - 1,
    });
  } else if (i > 0) {
    backtrack(a, b, dp, i - 1, j, result, oldStart, newStart);
    result.push({
      type: 'remove',
      content: a[i - 1],
      oldLineNum: oldStart + i - 1,
      newLineNum: null,
    });
  }
}

export function computeDiff(oldText: string, newText: string): DiffLine[] {
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');

  if (oldText === '') {
    return newLines.map((line, i) => ({
      type: 'add' as DiffType,
      content: line,
      oldLineNum: null,
      newLineNum: i + 1,
    }));
  }

  if (newText === '') {
    return oldLines.map((line, i) => ({
      type: 'remove' as DiffType,
      content: line,
      oldLineNum: i + 1,
      newLineNum: null,
    }));
  }

  const dp = longestCommonSubsequence(oldLines, newLines);
  const result: DiffLine[] = [];
  backtrack(oldLines, newLines, dp, oldLines.length, newLines.length, result, 1, 1);
  return result;
}
