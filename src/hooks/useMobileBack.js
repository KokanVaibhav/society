// src/hooks/useMobileBack.js
import { useEffect, useRef } from 'react';

export function useMobileBack(isOpen, onClose) {
  const pushedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) {
      pushedRef.current = false;
      return;
    }

    if (!pushedRef.current) {
      window.history.pushState({ kvSubView: true }, '');
      pushedRef.current = true;
    }

    const handlePopState = () => {
      pushedRef.current = false;
      if (typeof onCloseRef.current === 'function') {
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen]);
}
