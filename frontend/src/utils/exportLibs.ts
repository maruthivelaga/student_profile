// The spreadsheet and PDF libraries are large, so they load only when an export is requested.
export const loadXlsx = () => import('xlsx');

export const loadPdf = async () => {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  return { jsPDF, autoTable };
};
