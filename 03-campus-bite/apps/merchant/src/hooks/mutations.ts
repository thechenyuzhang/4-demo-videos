import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/lib/api'

/** Open / pause the store (header switch and 门店设置). */
export function useToggleOpen() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (open: boolean) => api.updateStore({ is_open: open }),
    onSuccess: (m) => {
      qc.setQueryData(['store'], m)
      toast.success(m.is_open ? '已开始营业，学生端可下单' : '已暂停营业，学生端显示「休息中」')
    },
    onError: (e: Error) => toast.error(e.message),
  })
}
