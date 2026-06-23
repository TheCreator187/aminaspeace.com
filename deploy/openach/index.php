<?php
/*********************************************************************************
 * OpenACH is an ACH payment processing platform
 * Copyright (C) 2011 Steven Brendtro, ALL RIGHTS RESERVED
 *
 * Refer to /legal/license.txt for license information, or view the full license
 * online at http://openach.com/community/license.txt
 ********************************************************************************/

include(dirname(__FILE__).'/vendor/autoload.php');

$config=dirname(__FILE__).'/protected/config/main.php';

defined('YII_DEBUG') or define('YII_DEBUG',true);
defined('YII_TRACE_LEVEL') or define('YII_TRACE_LEVEL',3);

require_once(dirname(__FILE__).'/vendor/yiisoft/yii/framework/yii.php');
$__cfg=require($config);
$__local=dirname(__FILE__).'/protected/config/local.php';
if (is_file($__local)) {
	$__cfg=CMap::mergeArray($__cfg, require($__local));
}
Yii::createWebApplication($__cfg)->run();
