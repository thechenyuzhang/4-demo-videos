import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { yuan } from '@/lib/format'
import type { Order } from '@/lib/types'
import { cn } from '@/lib/utils'

const PRESETS = ['食材已售完', '高峰期出餐能力不足', '本窗口即将打烊']

export function RejectDialog({
  order,
  open,
  onOpenChange,
  onConfirm,
  pending,
}: {
  order: Order
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (reason: string) => void
  pending: boolean
}) {
  const [preset, setPreset] = useState(PRESETS[0])
  const [custom, setCustom] = useState('')
  const reason = preset === 'custom' ? custom.trim() : preset

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-demo="reject-dialog">
        <DialogHeader>
          <DialogTitle>拒绝订单 {order.pickup_code}</DialogTitle>
          <DialogDescription>
            拒单后将自动退款 <b className="num text-slate-900">{yuan(order.total_cents)}</b>（{order.payment_method === 'campus_card' ? '退回校园卡' : '原路退回'}
            ），并实时通知 {order.user_name}。
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2" data-demo="reject-reasons">
          {PRESETS.map((p) => (
            <button
              type="button"
              key={p}
              onClick={() => setPreset(p)}
              data-demo="reject-reason"
              data-reason={p}
              className={cn(
                'rounded-lg border px-3 py-2.5 text-left text-sm transition-colors',
                preset === p ? 'border-rose-400 bg-rose-50 text-rose-700' : 'border-slate-200 hover:bg-slate-50',
              )}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPreset('custom')}
            data-demo="reject-reason-custom"
            className={cn(
              'rounded-lg border px-3 py-2.5 text-left text-sm transition-colors',
              preset === 'custom' ? 'border-rose-400 bg-rose-50 text-rose-700' : 'border-slate-200 hover:bg-slate-50',
            )}
          >
            其他原因…
          </button>
          {preset === 'custom' && (
            <Textarea
              autoFocus
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="告诉同学拒单原因，例如：今日米饭已售罄"
              maxLength={40}
              data-demo="reject-custom-input"
            />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            再想想
          </Button>
          <Button
            className="bg-rose-600 hover:bg-rose-600/90"
            disabled={pending || !reason}
            onClick={() => onConfirm(reason)}
            data-demo="reject-confirm"
          >
            确认拒单并退款 {yuan(order.total_cents)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
