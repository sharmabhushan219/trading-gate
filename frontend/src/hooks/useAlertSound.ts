import {useRef, useEffect} from 'react';

export const useAlertSound = (status: string) => {
  const audioContextRef = useRef<AudioContext | null>(null);
  const prevStatus = useRef<string | null>(null);

  const playAlert = () => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const audioContext = audioContextRef.current;
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.frequency.value = 800;
      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.setValueAtTime(0, audioContext.currentTime + 0.15) // fade out


      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.1);

      oscillator.start(audioContext.currentTime + 0.2);
      oscillator.stop(audioContext.currentTime + 0.3);

      oscillator.start(audioContext.currentTime + 0.4);
      oscillator.stop(audioContext.currentTime + 0.5);
    } catch (error) {
      console.error('Failed to play alert sound:', error);
    }
  }

  useEffect(() => {
    // TODO 7: check if status changed TO 'OPEN'
    // if previous was not OPEN and current is OPEN → play alert
    if (prevStatus.current && prevStatus.current !== 'OPEN' && status === 'OPEN') {
      playAlert();
    }
    prevStatus.current = status;
  }, [status]);

  useEffect(() => {
    // Cleanup audio context on unmount
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);
};