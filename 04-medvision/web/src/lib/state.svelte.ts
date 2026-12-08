import { api, ApiError } from './api.ts';
import type { Health, Sample, Study, TaskInfo, TaskKey } from './types.ts';

export type Cmap = 'jet' | 'inferno' | 'cyan';

export interface Toast {
	id: number;
	kind: 'info' | 'ok' | 'warn' | 'error';
	text: string;
}

const STORE_KEY = 'medvision.current';

class AppState {
	tasks = $state<TaskInfo[]>([]);
	samples = $state<Sample[]>([]);
	studies = $state<Study[]>([]);
	health = $state<Health | null>(null);
	currentId = $state<string | null>(null);
	toasts = $state<Toast[]>([]);
	ready = $state(false);
	analyzing = $state(false);
	opening = $state<string | null>(null);
	uploading = $state(false);
	modality = $state<'auto' | TaskKey>('auto');

	// viewer / explanation settings shared across pages
	showHeat = $state(true);
	heatOpacity = $state(0.55);
	cmap = $state<Cmap>('jet');
	camLayer = $state<'deep' | 'fine'>('deep');
	showBox = $state(false);

	current = $derived(this.studies.find((s) => s.id === this.currentId) ?? null);
	taskMap = $derived(Object.fromEntries(this.tasks.map((t) => [t.key, t])) as Record<TaskKey, TaskInfo>);

	#toastSeq = 0;

	async init() {
		try {
			const [tasks, samples, studies] = await Promise.all([api.tasks(), api.samples(), api.studies()]);
			this.tasks = tasks;
			this.samples = samples;
			this.studies = studies;
			const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORE_KEY) : null;
			this.currentId = studies.some((s) => s.id === saved) ? saved : (studies[0]?.id ?? null);
		} catch (e) {
			this.error(e);
		} finally {
			this.ready = true;
		}
		this.pollHealth();
	}

	async pollHealth() {
		try {
			this.health = await api.health();
		} catch {
			this.health = null;
		}
		setTimeout(() => this.pollHealth(), 10_000);
	}

	select(id: string | null) {
		this.currentId = id;
		if (id) localStorage.setItem(STORE_KEY, id);
	}

	upsert(study: Study) {
		const i = this.studies.findIndex((s) => s.id === study.id);
		if (i >= 0) this.studies[i] = study;
		else this.studies = [study, ...this.studies];
	}

	async refreshStudies() {
		try {
			this.studies = await api.studies();
		} catch (e) {
			this.error(e);
		}
	}

	async openSample(sampleId: string): Promise<Study | null> {
		this.opening = sampleId;
		try {
			const st = await api.createFromSample(sampleId);
			this.upsert(st);
			this.select(st.id);
			return st;
		} catch (e) {
			this.error(e);
			return null;
		} finally {
			this.opening = null;
		}
	}

	async upload(file: File): Promise<Study | null> {
		if (!file.type.startsWith('image/') && !/\.(png|jpe?g|bmp|tiff?|webp)$/i.test(file.name)) {
			this.toast('warn', `不支持的文件类型：${file.name}`);
			return null;
		}
		this.uploading = true;
		try {
			const st = await api.upload(file);
			this.upsert(st);
			this.select(st.id);
			this.toast('ok', `已导入 ${file.name} → ${st.id}`);
			return st;
		} catch (e) {
			this.error(e);
			return null;
		} finally {
			this.uploading = false;
		}
	}

	async analyze(id = this.currentId, task: string = this.modality): Promise<Study | null> {
		if (!id) return null;
		this.analyzing = true;
		const minDelay = new Promise((r) => setTimeout(r, 1100)); // let the scan animation play
		try {
			const [st] = await Promise.all([api.analyze(id, task), minDelay]);
			this.upsert(st);
			return st;
		} catch (e) {
			this.error(e);
			return null;
		} finally {
			this.analyzing = false;
		}
	}

	toast(kind: Toast['kind'], text: string, ms = 3800) {
		const id = ++this.#toastSeq;
		this.toasts = [...this.toasts, { id, kind, text }];
		setTimeout(() => (this.toasts = this.toasts.filter((t) => t.id !== id)), ms);
	}

	error(e: unknown) {
		const msg = e instanceof ApiError || e instanceof Error ? e.message : String(e);
		this.toast('error', msg, 6000);
	}
}

export const app = new AppState();

export const SEVERITY_COLOR: Record<string, string> = {
	critical: '#f43f5e',
	warning: '#f59e0b',
	benign: '#a3e635',
	normal: '#34d399'
};

export const FLAG_ZH: Record<string, string> = {
	critical: '重要发现',
	warning: '需关注',
	normal: '未见异常'
};

export const ARCH_NAME: Record<string, string> = {
	resnet18: 'ResNet-18',
	convnext_atto: 'ConvNeXt-Atto',
	efficientnet_b0: 'EfficientNet-B0'
};

export const TASK_SHORT: Record<string, string> = {
	pneumonia: '胸片',
	brain: '脑 MRI',
	derma: '皮肤镜',
	blood: '血涂片'
};

/** Nominal field of view per modality for the (estimated) ruler. */
export const FOV: Record<string, { size: number; unit: 'mm' | 'µm' }> = {
	pneumonia: { size: 260, unit: 'mm' },
	brain: { size: 220, unit: 'mm' },
	derma: { size: 22, unit: 'mm' },
	blood: { size: 26, unit: 'µm' }
};

export const CLASS_PALETTE = ['#22d3ee', '#f59e0b', '#f472b6', '#a78bfa', '#34d399', '#fb7185', '#60a5fa', '#facc15'];

export function fmtPct(p: number, digits = 1) {
	return `${(p * 100).toFixed(digits)}%`;
}

export function fmtTime(iso: string) {
	return iso.slice(5, 16).replace('T', ' ');
}
