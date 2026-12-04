import { useCallback, useState } from 'react'
import { useDropzone, type FileRejection } from 'react-dropzone'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { UploadIcon } from 'lucide-react'
import { uploadDocument } from '@/api/lightrag'
import { supportedFileTypes } from '@/lib/constants'
import { cn, errorMessage } from '@/lib/utils'

interface InlineUploadDropzoneProps {
  onUploadBatchAccepted?: () => void
  onDocumentsUploaded?: () => Promise<void>
}

export default function InlineUploadDropzone({
  onUploadBatchAccepted,
  onDocumentsUploaded
}: InlineUploadDropzoneProps) {
  const { t } = useTranslation()
  const [isUploading, setIsUploading] = useState(false)

  const onDrop = useCallback(
    async (acceptedFiles: File[], fileRejections: FileRejection[]) => {
      for (const rejection of fileRejections) {
        const msg =
          rejection.errors[0]?.message ||
          t('documentPanel.uploadDocuments.fileUploader.fileRejected', {
            name: rejection.file.name
          })
        toast.error(msg)
      }

      if (acceptedFiles.length === 0) return

      setIsUploading(true)
      const toastId = toast.loading(t('documentPanel.uploadDocuments.batch.uploading'))
      let batchAccepted = false
      let anySuccess = false

      try {
        for (const file of acceptedFiles) {
          try {
            const res = await uploadDocument(file)
            if (res.status === 'success') {
              anySuccess = true
              if (!batchAccepted) {
                batchAccepted = true
                onUploadBatchAccepted?.()
              }
            } else {
              toast.error(
                t('documentPanel.uploadDocuments.single.failed', {
                  name: file.name,
                  message: res.message
                })
              )
            }
          } catch (err) {
            toast.error(
              t('documentPanel.uploadDocuments.single.error', {
                name: file.name,
                error: errorMessage(err)
              })
            )
          }
        }

        if (anySuccess) {
          toast.success(t('documentPanel.uploadDocuments.batch.success'), { id: toastId })
          if (onDocumentsUploaded) {
            await onDocumentsUploaded()
          }
        } else {
          toast.dismiss(toastId)
        }
      } finally {
        setIsUploading(false)
      }
    },
    [onDocumentsUploaded, onUploadBatchAccepted, t]
  )

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: supportedFileTypes,
    disabled: isUploading
  })

  return (
    <div
      {...getRootProps()}
      className={cn(
        'border-border bg-card/60 hover:border-[var(--brand-cobalt-border)] hover:bg-card flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed px-5 py-3.5 text-sm transition-colors',
        isDragActive && 'border-primary bg-accent/60',
        isUploading && 'cursor-wait opacity-70'
      )}
    >
      <input {...getInputProps()} />
      <UploadIcon className="text-muted-foreground size-4 shrink-0" />
      <span className="text-muted-foreground">
        <strong className="font-semibold text-foreground">
          {t('seshat.docs.dropzoneLead')}
        </strong>{' '}
        {isUploading ? t('documentPanel.uploadDocuments.batch.uploading') : t('seshat.docs.dropzoneRest')}
      </span>
    </div>
  )
}
