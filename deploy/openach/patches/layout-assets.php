	// Use Yii CClientScript to load the CSS files
	$bu = Yii::app()->request->baseUrl;
	$clientScript->registerCssFile( $bu . '/css/form.css' );
	$clientScript->registerCoreScript('jquery.ui');
	$clientScript->registerCssFile( $bu . '/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.css' );
	$clientScript->registerCssFile( $bu . '/css/jquery.mobile.datebox-1.0.0.min.css' );
	$clientScript->registerCssFile( $bu . '/css/jquery.mobile.simpledialog.min.css' );
	$clientScript->registerCssFile( $bu . '/css/jquery.ui.keypad.css' );
	$clientScript->registerCssFile( $bu . '/css/main-mobile.css' );
	$clientScript->registerCssFile( $bu . '/css/openach-proxy-fixes.css' );
	$clientScript->registerCssFile( $bu . '/css/detailview.css' );
	$clientScript->registerCssFile( $bu . '/js/jquery.mobile-fixes.css' );

	// Use Yii CClientScript to load the javascript files so JQuery doesn't double load
	$clientScript = Yii::app()->clientScript;
	$clientScript->registerScriptFile( $bu . '/js/openach-base-path.js', CClientScript::POS_HEAD);
	$clientScript->registerScriptFile( $bu . '/js/jquery.pre-mobile.js', CClientScript::POS_HEAD);
	$clientScript->registerScriptFile( $bu . '/js/jquery.appear-1.1.1.min.js', CClientScript::POS_HEAD);
	$clientScript->registerScriptFile( $bu . '/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.js', CClientScript::POS_HEAD);

	// Load the core active form validation and list view libraries
	$clientScript->registerCoreScript('yiiactiveform');
	$listViewBaseUrl = Yii::app()->getAssetManager()->publish(Yii::getPathOfAlias('zii.widgets.assets')).'/listview';
	$clientScript->registerScriptFile($listViewBaseUrl.'/jquery.yiilistview.js',CClientScript::POS_END);

	// For the keypad
	$clientScript->registerScriptFile( $bu . '/js/jquery.jkey-1.2.js', CClientScript::POS_HEAD);

	// For the datebox
	$clientScript->registerScriptFile( $bu . '/js/jquery.mousewheel.min.js', CClientScript::POS_HEAD);
	$clientScript->registerScriptFile( $bu . '/js/jquery.mobile.datebox-1.0.0.min.js', CClientScript::POS_HEAD);
	$clientScript->registerScriptFile( $bu . '/js/jquery.mobile.datebox.i8n.en.js', CClientScript::POS_HEAD);
	$clientScript->registerScriptFile( $bu . '/js/jquery.mobile.simpledialog.min.js', CClientScript::POS_HEAD);

	// For the keypad
	$clientScript->registerScriptFile( $bu . '/js/jquery.ui.keypad.js', CClientScript::POS_HEAD);

	// Hide When Plugin
	$clientScript->registerScriptFile( $bu . '/js/jquery.ui.hidewhen.js', CClientScript::POS_HEAD);

	// Form-specific code
	$clientScript->registerScriptFile( $bu . '/js/openach-form.js', CClientScript::POS_HEAD);

