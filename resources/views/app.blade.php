<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">
        <title inertia>{{ config('app.name', 'Adaptive Exams') }}</title>
        @if (! empty($page['props']['siteSettings']['favicon_url']))
            <link rel="icon" href="{{ $page['props']['siteSettings']['favicon_url'] }}" />
        @endif
        <link rel="preconnect" href="https://fonts.bunny.net">
        <link href="https://fonts.bunny.net/css?family=cairo:400,500,600,700,800|plus-jakarta-sans:400,500,600,700,800|jetbrains-mono:400,500,600" rel="stylesheet" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" crossorigin="anonymous" />
        <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js" crossorigin="anonymous"></script>
        <script>
            (function () {
                try {
                    var defaultTheme = @json($page['props']['siteSettings']['default_theme'] ?? 'light');
                    var defaultLocale = @json($page['props']['siteSettings']['default_locale'] ?? 'en');
                    var theme = localStorage.getItem('exams_theme') || defaultTheme;
                    var locale = localStorage.getItem('exams_locale') || defaultLocale;
                    if (theme === 'dark') {
                        document.documentElement.classList.add('dark');
                    } else {
                        document.documentElement.classList.remove('dark');
                    }
                    document.documentElement.lang = locale;
                    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
                } catch (e) {}
            })();
        </script>
        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.jsx'])
        @inertiaHead
    </head>
    <body class="font-sans antialiased bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        @inertia
    </body>
</html>
