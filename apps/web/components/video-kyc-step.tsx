'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  createVideoChallenge,
  createVideoUploadIntent,
  finalizeVideoUpload,
  uploadVideoToPresignedPost,
} from '../lib/api';
import type { StepSubmissionResponse, VideoChallengeResponse } from '../lib/api';
import { toPersianDigits } from '../lib/persian';
import { CheckIcon, VideoIcon } from './icons';

type VideoStage =
  | 'opening'
  | 'ready'
  | 'recording'
  | 'review'
  | 'sending'
  | 'permission-denied'
  | 'no-microphone'
  | 'failed';

const MAX_RECORD_SECONDS = 8;

interface VideoKycStepProps {
  publicId: string;
  token: string;
  onCompleted: (result: StepSubmissionResponse) => void;
}

export function VideoKycStep({ publicId, token, onCompleted }: VideoKycStepProps) {
  const [stage, setStage] = useState<VideoStage>('opening');
  const [challenge, setChallenge] = useState<VideoChallengeResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(MAX_RECORD_SECONDS);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopStream = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  const loadCameraAndChallenge = useCallback(async () => {
    stopStream();

    try {
      const challengeData = await createVideoChallenge(publicId, token);
      setChallenge(challengeData);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.detail : 'دریافت کد احراز هویت ویدیویی با خطا مواجه شد.',
      );
      setStage('failed');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMessage('مرورگر شما از دسترسی به دوربین و میکروفون پشتیبانی نمی‌کند.');
      setStage('permission-denied');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: true,
      });
      if (stream.getAudioTracks().length === 0) {
        for (const t of stream.getTracks()) t.stop();
        setStage('no-microphone');
        return;
      }
      streamRef.current = stream;
      setStage('ready');
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setStage('no-microphone');
      } else {
        setStage('permission-denied');
      }
    }
  }, [publicId, stopStream, token]);

  const retryCameraAndChallenge = () => {
    setStage('opening');
    setErrorMessage(null);
    void loadCameraAndChallenge();
  };

  useEffect(() => {
    void loadCameraAndChallenge();
    return () => {
      stopStream();
    };
  }, [loadCameraAndChallenge, stopStream]);

  useEffect(() => {
    if ((stage === 'ready' || stage === 'recording') && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [stage]);

  useEffect(() => {
    return () => {
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
      }
    };
  }, [recordedUrl]);

  const stopRecording = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
  }, []);

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;

    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

    const recorder = new MediaRecorder(stream, { mimeType });
    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      setRecordedBlob(blob);
      setRecordedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      stopStream();
      setStage('review');
    };

    setSecondsLeft(MAX_RECORD_SECONDS);
    setStage('recording');
    recorder.start(250);

    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          stopRecording();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleSubmitVideo = async () => {
    if (!recordedBlob || !challenge) return;
    setStage('sending');
    setErrorMessage(null);

    try {
      const intent = await createVideoUploadIntent(
        publicId,
        token,
        challenge.challengeId,
        'video/webm',
        recordedBlob.size,
      );
      await uploadVideoToPresignedPost(intent.upload.url, intent.upload.fields, recordedBlob);
      const finalized = await finalizeVideoUpload(publicId, token, intent.uploadIntentId);
      onCompleted(finalized);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.detail
          : 'ارسال ویدیو با خطا مواجه شد. (برای تکمیل آپلود واقعی، سرویس ذخیره‌سازی S3/Silo باید فعال باشد.)',
      );
      setStage('failed');
    }
  };

  return (
    <div className="step-body">
      <div className="step-heading">
        <div className="step-icon-badge">
          <VideoIcon width={22} height={22} />
        </div>
        <h2>احراز هویت ویدیویی</h2>
        <p>چهره خود را داخل کادر قرار دهید و متن زیر را با صدای رسا بخوانید.</p>
      </div>

      {challenge && (
        <div className="kyc-prompt-card">
          <div className="kyc-code-row">
            <span className="kyc-code-label">کد تایید شما:</span>
            <strong className="kyc-code-value" dir="ltr">
              {toPersianDigits(challenge.code)}
            </strong>
          </div>
          <p className="kyc-statement">«{challenge.statement}»</p>
        </div>
      )}

      <div className="camera-box" data-camera-preview="true">
        {stage === 'opening' && (
          <div className="camera-placeholder">
            <div className="spinner" />
            <span>در حال آماده‌سازی دوربین و دریافت کد...</span>
          </div>
        )}

        {(stage === 'ready' || stage === 'recording') && (
          <>
            <video ref={videoRef} autoPlay playsInline muted className="camera-video" />
            {stage === 'recording' && (
              <div className="rec-indicator">
                <span className="rec-dot" />
                <span>در حال ضبط · {toPersianDigits(secondsLeft)} ثانیه</span>
              </div>
            )}
          </>
        )}

        {stage === 'review' && recordedUrl && (
          <video src={recordedUrl} controls playsInline className="camera-video">
            <track kind="captions" label="فارسی" />
          </video>
        )}

        {stage === 'sending' && (
          <div className="camera-placeholder">
            <div className="spinner" />
            <span>در حال ارسال و بررسی ویدیو...</span>
          </div>
        )}

        {stage === 'permission-denied' && (
          <div className="camera-placeholder error">
            <strong>دسترسی به دوربین و میکروفون رد شد</strong>
            <span>لطفاً از تنظیمات مرورگر دسترسی دوربین و میکروفون را فعال کنید.</span>
          </div>
        )}

        {stage === 'no-microphone' && (
          <div className="camera-placeholder error">
            <strong>میکروفون یا دوربین پیدا نشد</strong>
            <span>برای احراز هویت ویدیویی، وجود دوربین و میکروفون فعال ضروری است.</span>
          </div>
        )}

        {stage === 'failed' && (
          <div className="camera-placeholder error">
            <strong>ارسال ویدیو ناموفق بود</strong>
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {errorMessage && stage !== 'failed' && <p className="field-error">{errorMessage}</p>}

      <div className="step-actions">
        {stage === 'ready' && (
          <button type="button" className="btn btn-primary" onClick={startRecording}>
            شروع ضبط ویدیو
          </button>
        )}

        {stage === 'recording' && (
          <button type="button" className="btn btn-danger" onClick={stopRecording}>
            توقف ضبط ({toPersianDigits(secondsLeft)} ثانیه)
          </button>
        )}

        {stage === 'review' && (
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleSubmitVideo()}
            >
              <CheckIcon width={18} height={18} />
              تایید و ارسال ویدیو
            </button>
            <button type="button" className="btn btn-secondary" onClick={retryCameraAndChallenge}>
              ضبط مجدد
            </button>
          </div>
        )}

        {(stage === 'permission-denied' || stage === 'no-microphone' || stage === 'failed') && (
          <button type="button" className="btn btn-primary" onClick={retryCameraAndChallenge}>
            تلاش مجدد
          </button>
        )}
      </div>
    </div>
  );
}
