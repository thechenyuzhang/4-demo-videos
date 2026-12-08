import type {
	EmbeddingPayload,
	Health,
	ModelCard,
	RouterCard,
	Sample,
	Study,
	TaskInfo,
	ChatTurn,
	BatchRow
} from './types.ts';

export class ApiError extends Error {
	constructor(
		message: string,
		public status: number
	) {
		super(message);
	}
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	let res: Response;
	try {
		res = await fetch(path, init);
	} catch {
		throw new ApiError('无法连接后端服务（FastAPI :4401），请确认 dev.sh 已启动', 0);
	}
	if (!res.ok) {
		let msg = `${res.status} ${res.statusText}`;
		try {
			const body = await res.json();
			if (body?.detail) msg = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
		} catch {
			/* not json */
		}
		throw new ApiError(msg, res.status);
	}
	return (await res.json()) as T;
}

const json = (body: unknown): RequestInit => ({
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify(body)
});

export const api = {
	health: () => request<Health>('/api/health'),
	tasks: () => request<TaskInfo[]>('/api/tasks'),
	samples: () => request<Sample[]>('/api/samples'),
	studies: () => request<Study[]>('/api/studies'),
	study: (id: string) => request<Study>(`/api/studies/${id}`),
	createFromSample: (sample_id: string) => request<Study>('/api/studies', json({ sample_id })),
	upload: (file: File) => {
		const fd = new FormData();
		fd.append('file', file);
		return request<Study>('/api/studies/upload', { method: 'POST', body: fd });
	},
	analyze: (id: string, task: string) => request<Study>(`/api/studies/${id}/analyze`, json({ task })),
	deleteStudy: (id: string) => request<{ ok: boolean }>(`/api/studies/${id}`, { method: 'DELETE' }),
	templateReport: (id: string) => request<Study>(`/api/studies/${id}/report/template`, { method: 'POST' }),
	editReport: (id: string, body: { findings?: string; impression?: string; recommendations?: string[] }) =>
		request<Study>(`/api/studies/${id}/report`, { ...json(body), method: 'PUT' }),
	finalize: (id: string, signed_by: string) => request<Study>(`/api/studies/${id}/report/finalize`, json({ signed_by })),
	reopen: (id: string) => request<Study>(`/api/studies/${id}/report/reopen`, { method: 'POST' }),
	embedding: (task: string) => request<EmbeddingPayload>(`/api/tasks/${task}/embedding`),
	models: () => request<{ models: ModelCard[]; router: RouterCard | null }>('/api/models'),
	history: (id: string) => request<ChatTurn[]>(`/api/agent/history/${id}`),
	clearHistory: (id: string) => request<{ ok: boolean }>(`/api/agent/history/${id}`, { method: 'DELETE' }),
	batchFromSamples: (sample_ids: string[], task = 'auto') =>
		request<{ batch_id: string; study_ids: string[] }>('/api/batch', json({ sample_ids, task })),
	batchUpload: (files: File[], task = 'auto') => {
		const fd = new FormData();
		for (const f of files) fd.append('files', f);
		return request<{ batch_id: string; study_ids: string[] }>(`/api/batch/upload?task=${task}`, {
			method: 'POST',
			body: fd
		});
	},
	batches: () =>
		request<{ id: string; created_at: string; total: number; status: string; study_ids: string[] }[]>('/api/batch'),
	batch: (id: string) => request<{ id: string; status: string; total: number; created_at: string; items: BatchRow[] }>(`/api/batch/${id}`),
	reset: () => request<{ ok: boolean; studies: string[] }>('/api/admin/reset', { method: 'POST' })
};

/** Parse a text/event-stream response body into JSON events. */
export async function* readSSE<T = Record<string, unknown>>(res: Response): AsyncGenerator<T> {
	if (!res.body) return;
	const reader = res.body.getReader();
	const decoder = new TextDecoder();
	let buf = '';
	while (true) {
		const { value, done } = await reader.read();
		if (done) break;
		buf += decoder.decode(value, { stream: true });
		let idx: number;
		while ((idx = buf.search(/\r?\n\r?\n/)) >= 0) {
			const chunk = buf.slice(0, idx);
			buf = buf.slice(idx).replace(/^\r?\n\r?\n/, '');
			const data = chunk
				.split(/\r?\n/)
				.filter((l) => l.startsWith('data:'))
				.map((l) => l.slice(5).replace(/^ /, ''))
				.join('\n');
			if (data) {
				try {
					yield JSON.parse(data) as T;
				} catch {
					/* ignore malformed */
				}
			}
		}
	}
}

export async function streamSSE<T = Record<string, unknown>>(
	path: string,
	init?: RequestInit,
	signal?: AbortSignal
): Promise<AsyncGenerator<T>> {
	let res: Response;
	try {
		res = await fetch(path, { ...init, signal });
	} catch {
		throw new ApiError('无法连接后端服务（FastAPI :4401）', 0);
	}
	if (!res.ok) throw new ApiError(`${res.status} ${res.statusText}`, res.status);
	return readSSE<T>(res);
}
