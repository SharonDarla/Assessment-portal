let activeExamMedia = null;

export const setExamMediaStream = (stream) => {
  activeExamMedia = stream;
};

export const stopExamMedia = () => {
  activeExamMedia?.getTracks().forEach((track) => track.stop());
  activeExamMedia = null;
};
