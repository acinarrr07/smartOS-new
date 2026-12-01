/*
 * SmartOS — site ayarları.
 *
 * surveyUrl: Site Python sunucusu olmadan (ör. GitHub Pages'te) yayındayken anket sayfası
 *            yanıtları bu Google Form'a yönlendirir. Sunucu çalışırken sitenin kendi anket formu kullanılır.
 *
 * comments:  Yemek yorumları.
 *   formAction : "SmartOS Yemek Yorumları" Google Form'unun gönderim adresi (formResponse)
 *   fields     : formdaki alanların kimlikleri (entry.N)
 *   csvUrl     : Yanıt e-tablosundaki "Sitede Görünenler" sayfasının web'de yayınlanmış CSV adresi.
 *                Bu sayfada yalnızca "Form Yanıtları 1" sayfasında Onay sütununa "evet" yazılan yorumlar görünür.
 *   Boş bırakılırsa yorum bölümü gösterilmez.
 */
window.SMG = window.SMG || {};

SMG.config = {
  surveyUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSeNjukUr2KND0MUkDPW5Z3KjI36kcuCMlhw-Wq20Gp2SLm8xA/viewform',
  comments: {
    formAction: 'https://docs.google.com/forms/d/e/1FAIpQLSemAxfFUUaBdRpAvTk6WLJlnaUJj8xdp81bKKYUOz_0uwRSHQ/formResponse',
    fields: { dish: 'entry.375520697', name: 'entry.834869017', text: 'entry.465657848' },
    csvUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTCe-VmuoGXVqyB49x12p6M7yHm7Kp4cRAWOkOO8jQjhuiI7gFQTTlzBIeYIltTRWnBjq0da4rjTUMS/pub?gid=989039855&single=true&output=csv'
  }
};
