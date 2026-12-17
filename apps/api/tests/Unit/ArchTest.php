<?php

arch()->preset()->php();
arch()->preset()->security();

arch('settings are read from config, so the config cache is safe')
    ->expect('env')
    ->not->toBeUsedIn('App');
