import { useState } from 'react';
import { submitComplaint } from '../repositories/complaintRepository';
import { pickComplaintImage } from '../services/imageLibraryService';

export default function useComplaintViewModel({ user } = {}) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [imageAttachments, setImageAttachments] = useState([]);
  const [isPickingImage, setIsPickingImage] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);

  const update = (field, setter) => (value) => {
    setter(value);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setFormError(null);
    setSuccessMessage(null);
  };

  const chooseImage = async () => {
    if (isPickingImage) return;
    setIsPickingImage(true);
    try {
      const asset = await pickComplaintImage();
      if (!asset.length) return;
      if (imageAttachments.length + asset.length > 5) throw new Error('Attach up to 5 images to one complaint.');
      const prepared = asset.map((item) => {
        const source = `${item.fileName || ''} ${item.uri || ''}`;
        const extension = source.match(/\.([a-z0-9]+)(?:[?#]|\s|$)/i)?.[1]?.toLowerCase();
        const extensionType = ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' })[extension];
        const mimeType = item.mimeType || extensionType;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
          throw new Error('Choose JPG, PNG or WEBP images only.');
        }
        if (item.fileSize && item.fileSize > 5 * 1024 * 1024) {
          throw new Error('Each image must be smaller than 5 MB.');
        }
        return {
          uri: item.uri,
          mimeType,
          fileName: item.fileName || `complaint-image.${mimeType.split('/')[1]}`,
          fileSize: item.fileSize || null,
        };
      });
      setImageAttachments((previous) => [...previous, ...prepared.filter((item) => !previous.some((existing) => existing.uri === item.uri))]);
      setFormError(null);
    } catch (error) {
      const safeValidationMessages = [
        'Attach up to 5 images to one complaint.',
        'Choose JPG, PNG or WEBP images only.',
        'Each image must be smaller than 5 MB.',
      ];
      setFormError(safeValidationMessages.includes(error?.message)
        ? error.message
        : 'We could not open your photos. Check photo permissions and try again.');
    } finally {
      setIsPickingImage(false);
    }
  };

  const send = async () => {
    const next = {};
    if (subject.trim().length < 3) next.subject = 'Enter a subject of at least 3 characters.';
    if (message.trim().length < 10) next.message = 'Please describe the issue in at least 10 characters.';
    if (message.trim().length > 2000) next.message = 'The message must be 2,000 characters or fewer.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setIsSubmitting(true);
    setFormError(null);
    try {
      const result = await submitComplaint({ userId: user?.userId, subject, message, imageAttachments });
      setSuccessMessage(result.status === 'Received' ? 'Your complaint was sent successfully.' : 'Your complaint could not be sent. Please try again.');
      setSubject('');
      setMessage('');
      setImageAttachments([]);
    } catch (error) {
      setFormError(error?.message || 'Your complaint could not be saved. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    state: { subject, message, imageAttachments, errors, formError, isSubmitting, successMessage, isPickingImage },
    actions: {
      setSubject: update('subject', setSubject),
      setMessage: update('message', setMessage),
      chooseImage,
      removeImage: (uri) => setImageAttachments((previous) => previous.filter((item) => item.uri !== uri)),
      send,
    },
  };
}
