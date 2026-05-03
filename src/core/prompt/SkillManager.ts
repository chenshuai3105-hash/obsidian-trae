export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  prefix: string;
  systemPrompt: string;
  icon: string;
  category: 'code' | 'writing' | 'analysis';
}

const BUILTIN_SKILLS: SkillDefinition[] = [
  {
    id: 'review',
    name: '代码审查',
    description: '审查当前文件的代码质量、安全性和最佳实践',
    prefix: '$review',
    systemPrompt: '请审查以下代码。分析其质量、安全性、性能和最佳实践遵守情况。提供具体的改进建议。重点关注：1) 潜在的错误或缺陷 2) 安全漏洞 3) 性能问题 4) 代码风格和可读性 5) 改进建议。',
    icon: '🔍',
    category: 'analysis',
  },
  {
    id: 'refactor',
    name: '重构代码',
    description: '重构选中代码，提升可读性和可维护性',
    prefix: '$refactor',
    systemPrompt: '请重构以下代码，以提高可读性、可维护性和对 SOLID 原则的遵守。保持相同的功能但改进结构。适当提取函数，改进命名，简化复杂逻辑。',
    icon: '🛠️',
    category: 'code',
  },
  {
    id: 'test',
    name: '生成测试',
    description: '为选中代码生成单元测试',
    prefix: '$test',
    systemPrompt: '请为以下代码生成全面的单元测试。包括以下测试用例：1) 正常/预期行为 2) 边界情况 3) 错误处理。使用与现有代码库相同的测试框架和约定。',
    icon: '🧪',
    category: 'code',
  },
  {
    id: 'translate',
    name: '翻译文本',
    description: '将选中内容翻译为目标语言',
    prefix: '$translate',
    systemPrompt: '请翻译以下内容。保留原始格式、代码块和 markdown 结构。只翻译自然语言文本。如果查询中指定了目标语言，请使用该语言；否则翻译为中文。',
    icon: '🌐',
    category: 'writing',
  },
  {
    id: 'explain',
    name: '解释代码',
    description: '逐行解释选中的代码的工作原理',
    prefix: '$explain',
    systemPrompt: '请详细解释以下代码。逐段分解，解释：1) 每部分的功能 2) 为什么使用特定的方法 3) 各部分如何协同工作 4) 任何重要算法或模式的使用。假设读者具有基础编程知识。',
    icon: '📖',
    category: 'analysis',
  },
  {
    id: 'doc',
    name: '生成文档',
    description: '为选中代码生成 JSDoc 注释和文档',
    prefix: '$doc',
    systemPrompt: '请为以下代码生成全面的文档。为函数、类和复杂逻辑添加适当的 JSDoc/TSDoc 注释。包括：1) 参数描述 2) 返回值描述 3) 适用时提供使用示例 4) 类型信息。',
    icon: '📝',
    category: 'writing',
  },
  {
    id: 'optimize',
    name: '性能优化',
    description: '分析并优化代码性能',
    prefix: '$optimize',
    systemPrompt: '请分析并优化以下代码的性能。识别：1) 低效的算法或数据结构 2) 不必要的计算 3) 内存泄漏或过度分配 4) 异步/Promise 反模式。在保持相同功能的同时提供优化方案。',
    icon: '⚡',
    category: 'code',
  },
  {
    id: 'fix',
    name: '修复问题',
    description: '诊断并修复代码中的问题',
    prefix: '$fix',
    systemPrompt: '请诊断并修复以下代码中的问题。识别：1) 语法错误 2) 逻辑错误 3) 类型错误 4) 运行时错误风险。解释问题所在以及修复方法。如果存在多个问题，请逐一处理。',
    icon: '🔧',
    category: 'code',
  },
];

export class SkillManager {
  private skills: SkillDefinition[] = [...BUILTIN_SKILLS];

  getSkills(): SkillDefinition[] {
    return [...this.skills];
  }

  findByPrefix(prefix: string): SkillDefinition | undefined {
    const cleanPrefix = prefix.startsWith('$') ? prefix : `$${prefix}`;
    return this.skills.find(
      s => s.prefix.toLowerCase() === cleanPrefix.toLowerCase()
    );
  }

  searchSkills(query: string): SkillDefinition[] {
    if (!query) return this.skills;
    const cleanQuery = query.startsWith('$') ? query.slice(1) : query;
    const lower = cleanQuery.toLowerCase();

    return this.skills.filter(s =>
      s.id.toLowerCase().includes(lower) ||
      s.name.toLowerCase().includes(lower) ||
      s.description.toLowerCase().includes(lower)
    );
  }

  addSkill(skill: SkillDefinition): void {
    this.skills.push(skill);
  }

  removeSkill(id: string): void {
    const idx = this.skills.findIndex(s => s.id === id);
    if (idx >= 0) {
      this.skills.splice(idx, 1);
    }
  }
}
