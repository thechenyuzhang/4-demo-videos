package dev.lumen.admin;

import java.util.List;

/**
 * The landmark papers and the hand-written Chinese notes the demo starts with.
 */
final class SeedData {

	private SeedData() {
	}

	static final List<String> PAPERS = List.of("1706.03762", "2005.11401", "2210.03629", "2201.11903", "2106.09685",
			"2006.11239", "2010.11929", "2302.04761");

	record SeedNote(String title, List<String> arxivIds, int daysAgo, boolean pinned, String content) {
	}

	static final List<SeedNote> NOTES = List.of(new SeedNote("Transformer 架构速记", List.of("1706.03762"), 9, true, """
			## 核心结构
			- 编码器、解码器各 6 层；每层 = 多头自注意力 + 逐位置前馈网络，外加残差连接与 LayerNorm
			- 缩放点积注意力：$\\mathrm{Attention}(Q,K,V)=\\mathrm{softmax}\\left(\\frac{QK^\\top}{\\sqrt{d_k}}\\right)V$
			- 多头：$h=8$，$d_k=d_v=64$，在不同表示子空间中并行建模依赖关系

			## 值得注意的细节
			- 除以 $\\sqrt{d_k}$ 是为了避免点积过大、softmax 进入梯度极小的区域
			- 位置编码使用不同频率的正弦 / 余弦函数，理论上可外推到更长序列
			- WMT14 英德翻译 BLEU 28.4，训练成本只有此前最优模型的一小部分

			## 待思考
			- 自注意力的 $O(n^2)$ 复杂度在长文档场景下如何缓解？稀疏注意力还是检索增强？
			"""),
			new SeedNote("RAG：参数化 + 非参数化记忆", List.of("2005.11401"), 7, false, """
					## 一句话
					把预训练 seq2seq 生成器（BART）与基于 DPR 的维基百科稠密检索器结合，端到端联合微调。

					## 两种变体
					| 变体 | 检索粒度 | 特点 |
					|---|---|---|
					| RAG-Sequence | 整个输出共享同一批文档 | 生成更连贯 |
					| RAG-Token | 每个 token 可以依赖不同文档 | 能综合多篇文档的信息 |

					## 对课题的启发
					- 训练时只更新 query encoder，文档索引无需重建，工程上非常友好
					- 直接替换索引即可实现“知识热更新”，很适合文献助手这类知识频繁变化的场景
					"""),
			new SeedNote("ReAct vs Toolformer：工具使用的两条路线", List.of("2210.03629", "2302.04761"), 5, true, """
					- **ReAct**：纯提示工程，交替生成 *Thought / Action / Observation*，无需训练，可解释性强，是多数 Agent 框架的基础
					- **Toolformer**：自监督地在语料中插入 API 调用，只保留能降低后续 token 困惑度的调用，再用这些数据微调模型
					- **共同点**：都让模型自己决定“何时调用、调用什么、如何使用结果”
					- **区别**：ReAct 依赖大模型的上下文学习能力；Toolformer 把工具使用能力内化进参数

					> TODO：本项目研究助理的 Agent Trace 本质上就是一条 ReAct 轨迹，可以拿来做组会演示。
					"""),
			new SeedNote("LoRA 复现计划", List.of("2106.09685"), 4, false, """
					## 原理
					冻结预训练权重 $W_0$，只训练低秩增量：$W = W_0 + BA$，其中 $B\\in\\mathbb{R}^{d\\times r}$，$A\\in\\mathbb{R}^{r\\times k}$，$r \\ll \\min(d,k)$。

					## 复现计划
					1. 基座：Qwen3-4B，仅在 $W_q, W_v$ 上加 LoRA，$r=8$，$\\alpha=16$
					2. 数据：中文科研问答约 2 万条
					3. 对比：全参微调 / LoRA / QLoRA 的显存占用与效果

					## 备注
					论文在 GPT-3 175B 上报告：可训练参数减少约 10000 倍，显存需求降低约 3 倍，且推理没有额外延迟。
					"""),
			new SeedNote("DDPM 训练目标笔记", List.of("2006.11239"), 3, false, """
					- 前向过程逐步加入高斯噪声：$q(x_t\\mid x_{t-1})=\\mathcal{N}\\left(x_t;\\sqrt{1-\\beta_t}\\,x_{t-1},\\beta_t I\\right)$
					- 简化训练目标——预测噪声：$L_{\\text{simple}}=\\mathbb{E}_{t,x_0,\\epsilon}\\left[\\lVert\\epsilon-\\epsilon_\\theta(x_t,t)\\rVert^2\\right]$
					- 与去噪分数匹配、Langevin 动力学的联系，是理解后续 score-based 模型的关键
					- CIFAR-10 无条件生成 FID 3.17
					"""),
			new SeedNote("组会准备：规模效应", List.of("2010.11929", "2201.11903"), 1, false, """
					两篇论文都揭示了“规模”的作用：
					- **ViT**：只有在 ImageNet-21k / JFT-300M 上大规模预训练后，纯 Transformer 才超过 CNN；小数据上缺少归纳偏置
					- **Chain-of-Thought**：思维链提示只在约 100B 参数以上的模型中显著有效，是一种“涌现能力”

					**讨论问题**：4B 这样的小模型，能否通过工具调用（检索、计算器）或蒸馏来弥补推理能力的不足？
					"""));

	static final String SEED_QUESTION = "Transformer 为什么要使用多头注意力，而不是单头注意力？";

}
