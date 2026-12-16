//src/utils/uploadUtils.js
export function validateAndReadFile(file, { allowedTypes = ['application/pdf'], maxMB = 2 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('कृपया फाईल निवडा.'));
    if (!allowedTypes.includes(file.type)) {
      return reject(new Error('अवैध फाईल प्रकार! कृपया योग्य फाईल निवडा.'));
    }
    if (file.size > maxMB * 1024 * 1024) {
      return reject(new Error(`फाईलचा आकार ${maxMB} MB पेक्षा कमी असावा.`));
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      resolve({
        fileName: file.name,
        mimeType: file.type,
        base64: e.target.result.split(',')[1],
      });
    };
    reader.onerror = () => reject(new Error('फाईल वाचताना त्रुटी आली.'));
    reader.readAsDataURL(file);
  });
}
