/* OpenACH behind /openach/ on aminaspeace.com — jQuery Mobile path + ajax fixes. */
(function ($) {
  var BASE = '/openach/';

  $(document).on('mobileinit', function () {
    if (!$.mobile) {
      return;
    }
    $.mobile.hashListeningEnabled = false;
    $.mobile.pushStateEnabled = false;
    $.mobile.ajaxEnabled = true;
    if ($.mobile.path) {
      $.mobile.path.documentBase = BASE;
      $.mobile.path.rootUrl = BASE;
      $.mobile.path.documentUrl = window.location.href;
    }
  });

  if ($.ajaxPrefilter) {
    $.ajaxPrefilter(function (options) {
      if (!options.url || /^https?:/i.test(options.url)) {
        return;
      }
      if (options.url.charAt(0) === '/' && options.url.indexOf(BASE) !== 0) {
        options.url = BASE + options.url.replace(/^\//, '');
      }
    });
  }
})(jQuery);
