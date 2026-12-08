export type Severity = 'normal' | 'benign' | 'warning' | 'critical';
export type TaskKey = 'pneumonia' | 'brain' | 'derma' | 'blood';

export interface ClassInfo {
	key: string;
	zh: string;
	en: string;
	severity: Severity;
}

export interface TaskInfo {
	key: TaskKey;
	title: string;
	title_en: string;
	modality: string;
	modality_zh: string;
	body_part: string;
	arch: string;
	available: boolean;
	classes: ClassInfo[];
}

export interface Patient {
	id: string;
	sex: string;
	age: string;
}

export interface Sample {
	id: string;
	task: TaskKey;
	file: string;
	url: string;
	label: string;
	label_zh: string;
	severity: Severity;
	difficulty: '典型' | '疑难';
	width: number;
	height: number;
	patient: Patient;
	task_title: string;
	modality: string;
}

export interface ProbItem {
	key: string;
	en: string;
	zh: string;
	prob: number;
	severity: Severity;
}

export interface Region {
	description: string;
	image_space: string;
	area_pct: number;
	centroid: [number, number];
	bbox: [number, number, number, number];
	peak: [number, number];
	components: number;
	focality: string;
	mean_activation?: number;
}

export interface Neighbor {
	rank: number;
	case: number;
	label: string;
	label_zh: string;
	pred: string;
	similarity: number;
	severity: Severity;
}

export interface Analysis {
	task: TaskKey;
	task_title: string;
	modality: string;
	modality_zh: string;
	auto: boolean;
	router: Record<string, number>;
	router_conf: number;
	model: { arch: string; params: number; test_acc: number; test_auc: number; input: string };
	probs: ProbItem[];
	top: ProbItem & { note?: string };
	flag: 'critical' | 'warning' | 'normal';
	confidence_level: '高' | '中' | '低';
	neighbor_agreement: number | null;
	latency: { inference_ms: number; gradcam_ms: number; total_ms: number; device: string };
	cam_layers: Record<'deep' | 'fine', { layer: string; grid: string }>;
	region: Region;
	feature_maps: { layer: string; label: string; shape: [number, number, number]; channels: number[] }[];
	projection: [number, number] | null;
	neighbors: Neighbor[];
	neighbor_vote: Record<string, number>;
	artifacts: Record<string, string>;
	analyzed_at: string;
	ground_truth?: string | null;
}

export interface Report {
	exam: {
		study_id: string;
		accession: string;
		patient_id: string;
		sex: string;
		age: string;
		modality: string;
		modality_zh: string;
		body_part: string;
		exam_time: string;
		model: string;
	};
	findings: string;
	impression: string;
	confidence: {
		level: '高' | '中' | '低';
		top_label: string;
		probability: number;
		neighbor_agreement: number | null;
		model_auc: number;
	};
	recommendations: string[];
	critical: boolean;
	author: string;
	generated_by: 'agent' | 'template' | 'edited';
	status: 'draft' | 'final';
	signed_by: string | null;
	signed_at: string | null;
	updated_at: string;
	disclaimer: string;
}

export type StudyStatus = 'pending' | 'analyzed' | 'draft' | 'final';

export interface Study {
	id: string;
	seq: number;
	accession: string;
	created_at: string;
	updated_at: string;
	source: 'sample' | 'upload' | 'batch';
	sample_id: string | null;
	batch_id: string | null;
	filename: string;
	width: number;
	height: number;
	channels: number;
	patient: Patient;
	ground_truth: string | null;
	task: TaskKey | null;
	status: StudyStatus;
	status_zh: string;
	flag: 'critical' | 'warning' | 'normal' | null;
	analysis: Analysis | null;
	report: Report | null;
	image_url: string;
	thumb_url: string;
}

export interface Health {
	ok: boolean;
	device: string;
	models: TaskKey[];
	router: boolean;
	ollama: { ok: boolean; model: string; reachable: boolean };
	studies: number;
	avg_latency_ms: number | null;
	disclaimer: string;
}

export interface EmbeddingPayload {
	task: TaskKey;
	classes: ClassInfo[];
	points: [number, number, number, number, number][];
	meta: {
		points: number;
		dim: number;
		tile: number;
		cols: number;
		knn10_acc: number;
		subset_of_test: number;
		projection: string;
		umap: Record<string, unknown>;
	} | null;
}

export interface PerClass {
	label: string;
	precision: number;
	recall: number;
	f1: number;
	support: number;
}

export interface ModelCard {
	task: TaskKey;
	title_zh: string;
	arch: string;
	pretrained: string;
	params: number;
	input_size: number;
	native_size: number;
	classes: { key: string; en: string; zh: string }[];
	dataset: { name: string; source: string; license: string; train: number; val: number; test: number; train_class_counts: number[] };
	train_config: Record<string, string | number>;
	history: { epoch: number; train_loss: number; train_acc: number; val_loss: number; val_acc: number; val_auc: number; lr: number; time_s: number }[];
	best_epoch: number;
	test: {
		acc: number;
		auc_macro: number;
		f1_macro: number;
		per_class: PerClass[];
		confusion: number[][];
		roc: { label: string; auc: number; fpr: number[]; tpr: number[] }[];
	};
	latency: { mps_ms: number; cpu_ms: number; batch: number };
	weights_mb: number;
	train_time_s: number;
	modality: string;
	modality_zh: string;
	index: { points: number; dim: number; knn10_acc: number } | null;
	severity: Record<string, Severity>;
}

export interface RouterCard {
	model: string;
	train_samples: number;
	test_samples: number;
	test_acc: number;
	confusion: number[][];
}

export interface ToolTrace {
	id: string;
	name: string;
	args: Record<string, unknown>;
	status: 'running' | 'done';
	ms?: number;
	summary?: string;
	content?: unknown;
}

export interface ChatTurn {
	role: 'user' | 'assistant';
	text: string;
	tools?: ToolTrace[];
	report?: Report | null;
	error?: string;
	ms?: number;
	streaming?: boolean;
	created_at?: string;
}

export interface BatchRow {
	id: string;
	filename: string;
	thumb_url: string;
	status: StudyStatus;
	ground_truth: string | null;
	task: TaskKey | null;
	modality_zh: string | null;
	router_conf: number | null;
	top: (ProbItem & { note?: string }) | null;
	flag: 'critical' | 'warning' | 'normal' | null;
	confidence_level: '高' | '中' | '低' | null;
	latency_ms: number | null;
	region: string | null;
}
