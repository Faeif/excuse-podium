import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import type { RecorderSubmission } from '../../voice/DefendantRecorder.tsx'

/** Hands an excuse in, as sound when that works and as text when it does not. */
export function useRecordingUpload(roomCode: string, playerToken: string | null) {
  const { t: tCards } = useTranslation('cards')
  const [lastSubmitText, setLastSubmitText] = useState<string | null>(null)
  const uploadRecording = useCallback(
    async (submission: RecorderSubmission, recordingId: number): Promise<boolean> => {
      if (!playerToken) {
        setLastSubmitText(tCards('record.failed'))
        return false
      }
      const reportStatus = async (
        status: 'uploaded' | 'typed' | 'failed',
        objectKey?: string,
        transcript?: string,
      ) => {
        const response = await fetch(`/api/rooms/${roomCode}/recording-status`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${playerToken}`,
            'content-type': 'application/json',
            'x-idempotency-key': crypto.randomUUID().replaceAll('-', ''),
          },
          body: JSON.stringify({
            recordingId,
            status,
            ...(objectKey ? { objectKey } : {}),
            ...(transcript ? { transcript } : {}),
          }),
          signal: AbortSignal.timeout(10_000),
        })
        if (!response.ok) throw new Error('recording status update failed')
      }
      if (!submission.audioBlob || !submission.mimeType || submission.audioBlob.size === 0) {
        if (!submission.transcript) {
          setLastSubmitText(tCards('record.uploadFailed'))
          return false
        }
        try {
          await reportStatus('typed', undefined, submission.transcript)
          setLastSubmitText(tCards('record.statusTyped'))
          return true
        } catch {
          setLastSubmitText(tCards('record.uploadFailed'))
          return false
        }
      }
      setLastSubmitText(tCards('record.uploading'))
      try {
        const planResponse = await fetch(`/api/rooms/${roomCode}/recording-upload`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${playerToken}`,
            'content-type': 'application/json',
            'x-idempotency-key': crypto.randomUUID().replaceAll('-', ''),
          },
          body: JSON.stringify({
            recordingId,
            contentType: submission.mimeType,
            sizeBytes: submission.audioBlob.size,
          }),
          signal: AbortSignal.timeout(10_000),
        })
        if (!planResponse.ok) throw new Error('recording upload plan failed')
        const plan = z
          .discriminatedUnion('storageMode', [
            z
              .object({
                storageMode: z.literal('local'),
                uploadId: z.string().uuid(),
                putUrl: z.string(),
                headers: z.object({ 'Content-Type': z.string() }).strict().optional(),
              })
              .strict(),
            z
              .object({
                storageMode: z.literal('gcs-v4'),
                uploadId: z.string().uuid(),
                putUrl: z.url(),
                headers: z
                  .object({
                    'Content-Type': z.string(),
                    'x-goog-content-length-range': z.string(),
                    'x-goog-if-generation-match': z.literal('0'),
                  })
                  .strict(),
              })
              .strict(),
          ])
          .parse(await planResponse.json())
        if (
          plan.storageMode === 'local' &&
          plan.putUrl !== `/api/rooms/${roomCode}/recording-upload/${plan.uploadId}`
        )
          throw new Error('invalid upload plan')
        if (
          plan.storageMode === 'gcs-v4' &&
          new URL(plan.putUrl).origin !== 'https://storage.googleapis.com'
        )
          throw new Error('invalid upload plan')

        const putHeaders =
          plan.storageMode === 'local'
            ? {
                authorization: `Bearer ${playerToken}`,
                'content-type': plan.headers?.['Content-Type'] ?? submission.mimeType,
              }
            : plan.headers
        let uploaded = false
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const uploadResponse = await fetch(plan.putUrl, {
              method: 'PUT',
              headers: putHeaders,
              body: submission.audioBlob,
              signal: AbortSignal.timeout(25_000),
            })
            if (uploadResponse.ok) {
              uploaded = true
              break
            }
            if (uploadResponse.status >= 400 && uploadResponse.status < 500) break
          } catch {
            // Retry transient network timeout once before falling back to typed excuse
          }
        }
        if (!uploaded) throw new Error('recording upload failed')
        await reportStatus('uploaded', plan.uploadId, submission.transcript)
        setLastSubmitText(tCards('record.uploaded'))
        return true
      } catch {
        setLastSubmitText(tCards('record.uploadFailed'))
        return false
      }
    },
    [playerToken, roomCode, tCards],
  )
  return { uploadRecording, lastSubmitText, setLastSubmitText }
}
