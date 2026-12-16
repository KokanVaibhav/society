//src\utils\alert.js
import Swal from 'sweetalert2';

export const showSuccess = (title, text = '') =>
  Swal.fire({ icon: 'success', title, text, timer: 1800, showConfirmButton: false });

export const showError = (title, text = '') =>
  Swal.fire({ icon: 'error', title, text, confirmButtonColor: '#dc2626' });

export const showWarning = (title, text = '') =>
  Swal.fire({ icon: 'warning', title, text, confirmButtonColor: '#2563eb' });

export const showLoading = (title = 'प्रक्रिया सुरू आहे...') =>
  Swal.fire({ title, allowOutsideClick: false, didOpen: () => Swal.showLoading() });

export const closeAlert = () => Swal.close();

export const confirmAction = async ({ title, text, confirmText = 'हो, पुढे जा', cancelText = 'रद्द करा' }) => {
  const res = await Swal.fire({
    icon: 'question',
    title,
    text,
    showCancelButton: true,
    confirmButtonColor: '#2563eb',
    cancelButtonColor: '#64748b',
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
  });
  return res.isConfirmed;
};
