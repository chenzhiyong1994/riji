package local.jilian.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.AtomicFile;
import android.view.HapticFeedbackConstants;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Base64;
import org.json.JSONObject;

public class MainActivity extends Activity {

  private static final String ORIGIN = "https://app.jilian.local/";
  private static final int EXPORT = 20,
    IMPORT = 21,
    PHOTO = 22,
    NOTIFICATIONS = 23,
    MAX_BACKUP = 16 * 1024 * 1024;
  private WebView web;
  private FrameLayout root;
  private byte[] pendingExport;
  private boolean exportingBackup;
  private ValueCallback<Uri[]> pendingPhoto;
  private long pendingRest;
  private boolean requestingNotifications;
  private String exportMessage = "备份已保存";
  private boolean pageReady;
  private Runnable dismissSystemSplash;

  @Override
  public void onCreate(Bundle saved) {
    super.onCreate(saved);
    if (PosterProvider.folder(this).isDirectory()) {
      new Thread(() -> PosterProvider.expire(getApplicationContext()), "riji-expire").start();
    }
    if (Build.VERSION.SDK_INT >= 31) {
      getSplashScreen().setOnExitAnimationListener(splash -> {
        if (pageReady) splash.remove();
        else dismissSystemSplash = splash::remove;
      });
    }
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(40, 39, 44));
    root = new FrameLayout(this);
    root.setBackgroundColor(Color.rgb(40, 39, 44));
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    setContentView(root);
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      root.setOnApplyWindowInsetsListener((view, insets) -> {
        android.graphics.Insets safe = insets.getInsets(
          WindowInsets.Type.systemBars() | WindowInsets.Type.ime()
        );
        view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
        return WindowInsets.CONSUMED;
      });
      root.requestApplyInsets();
    }
    WebView.setWebContentsDebuggingEnabled(
      (getApplicationInfo().flags &
          android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) !=
        0
    );
    web.setImportantForAccessibility(
      android.view.View.IMPORTANT_FOR_ACCESSIBILITY_YES
    );
    // JavaScript 仅用于 APK 内的页面；资源拦截器、CSP 和零网络权限共同限制访问。
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(false);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setSupportZoom(false);
    settings.setMediaPlaybackRequiresUserGesture(true);
    web.addJavascriptInterface(new LocalBridge(), "NativeStore");
    web.setWebChromeClient(new WebChromeClient() {
      @Override
      public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result,
          FileChooserParams params) {
        if (params.getMode() != FileChooserParams.MODE_OPEN ||
            !Arrays.stream(params.getAcceptTypes()).flatMap(t -> Arrays.stream(t.split(",")))
              .map(String::trim).anyMatch(t -> "image/png".equals(t) || "image/jpeg".equals(t)))
          return false;
        if (pendingPhoto != null) pendingPhoto.onReceiveValue(null);
        pendingPhoto = result;
        try {
          startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("image/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/png", "image/jpeg"})
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, false)
            .putExtra(Intent.EXTRA_LOCAL_ONLY, true), PHOTO);
        } catch (RuntimeException ex) {
          pendingPhoto = null;
          result.onReceiveValue(null);
          callback("nativeMessage", "无法打开本机图片选择器");
        }
        return true;
      }
    });
    web.setWebViewClient(
      new WebViewClient() {
        @Override
        public void onPageCommitVisible(WebView view, String url) {
          // 首屏内容可以绘制后再移除系统启动图，避免露出空白 WebView。
          pageReady = true;
          if (dismissSystemSplash != null) {
            dismissSystemSplash.run();
            dismissSystemSplash = null;
          }
        }

        @Override
        public boolean shouldOverrideUrlLoading(
          WebView view,
          WebResourceRequest request
        ) {
          return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(
          WebView view,
          WebResourceRequest request
        ) {
          String uri = request.getUrl().toString();
          if (!uri.startsWith(ORIGIN)) return blocked();
          String file = request.getUrl().getPath().substring(1);
          if (file.isEmpty()) file = "index.html";
          if (file.contains("..") || file.contains("\\")) return blocked();
          try {
            String mime = file.endsWith(".js")
              ? "application/javascript"
              : file.endsWith(".css")
                ? "text/css"
                : file.endsWith(".gif")
                  ? "image/gif"
                  : file.endsWith(".webp")
                    ? "image/webp"
                    : file.endsWith(".png")
                      ? "image/png"
                      : file.endsWith(".svg")
                        ? "image/svg+xml"
                        : "text/html";
            return new WebResourceResponse(
              mime,
              "UTF-8",
              getAssets().open(file)
            );
          } catch (Exception ignored) {
            return blocked();
          }
        }
      }
    );
    web.loadUrl(ORIGIN + "index.html");
    if (
      Build.VERSION.SDK_INT >= 33
    ) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
      android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
      this::handleBack
    );
  }

  @Override
  protected void onPause() {
    RestReminder.foreground = false;
    if (web != null) {
      web.evaluateJavascript(
        "window.pauseExerciseAnimation && window.pauseExerciseAnimation()",
        null
      );
      web.onPause();
    }
    super.onPause();
  }

  @Override
  protected void onResume() {
    super.onResume();
    RestReminder.foreground = true;
    if (web != null) web.onResume();
    notifySystemTheme();
  }

  @Override
  public void onConfigurationChanged(Configuration config) {
    super.onConfigurationChanged(config);
    notifySystemTheme();
  }

  private void notifySystemTheme() {
    if (web != null && pageReady)
      web.evaluateJavascript("window.systemThemeChanged?.()", null);
  }

  private WebResourceResponse blocked() {
    return new WebResourceResponse(
      "text/plain",
      "UTF-8",
      403,
      "Blocked",
      java.util.Collections.emptyMap(),
      new ByteArrayInputStream(new byte[0])
    );
  }

  private void callback(String function, String message) {
    runOnUiThread(() -> {
      if (isDestroyed() || isFinishing()) return;
      web.evaluateJavascript(
        "window." + function + "(" + JSONObject.quote(message) + ")",
        null
      );
    });
  }

  private AtomicFile previousState(boolean alternate) {
    String name = alternate ? "before-replace-alt.json" : "before-replace.json";
    return new AtomicFile(new File(getNoBackupFilesDir(), name));
  }

  private void scheduleReminder(long deadline) {
    pendingRest = deadline;
    RestReminder.cancel(this);
    if (deadline <= System.currentTimeMillis()) return;
    if (Build.VERSION.SDK_INT >= 33 && RestReminder.permissionMissing(this)) {
      if (!requestingNotifications) {
        requestingNotifications = true;
        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATIONS);
      }
      return;
    }
    if (!RestReminder.schedule(this, deadline))
      callback("nativeMessage", "系统通知已关闭，休息计时仍可在应用内查看");
  }

  @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
    super.onRequestPermissionsResult(request, permissions, results);
    if (request != NOTIFICATIONS) return;
    requestingNotifications = false;
    if (pendingRest <= System.currentTimeMillis()) return;
    if (RestReminder.permissionMissing(this))
      callback("nativeMessage", "未允许通知，休息计时仍可在应用内查看");
    else scheduleReminder(pendingRest);
  }

  public class LocalBridge {
    private static final String RECOVERY_SLOT = "alternate-recovery-slot";
    private Boolean stagedSlot;

    @JavascriptInterface
    public String load() {
      return getSharedPreferences("training", MODE_PRIVATE).getString(
        "state",
        ""
      );
    }

    @JavascriptInterface
    public synchronized boolean save(String state) {
      Boolean candidate = stagedSlot;
      stagedSlot = null;
      boolean committed = false;
      try {
        if (state == null || state.getBytes(StandardCharsets.UTF_8).length > MAX_BACKUP) return false;
        new JSONObject(state);
        SharedPreferences prefs = getSharedPreferences("training", MODE_PRIVATE);
        String before = prefs.getString("state", null);
        SharedPreferences.Editor edit = prefs.edit().putString("state", state);
        // Switch the recovery pointer and live state in a single commit. A
        // process death can leave an unused file, never a mismatched pointer.
        if (candidate != null) edit.putBoolean(RECOVERY_SLOT, candidate);
        try {
          committed = edit.commit();
          return committed;
        } finally {
          if (!committed) {
            SharedPreferences.Editor rollback = prefs.edit().putString("state", before);
            if (candidate != null) rollback.putBoolean(RECOVERY_SLOT, !candidate);
            rollback.apply();
          }
        }
      } catch (Exception ex) {
        return false;
      } finally {
        if (candidate != null) {
          // Only the inactive slot can be removed, and cleanup must never
          // change the outcome of a successful save.
          try {
            previousState(committed ? !candidate : candidate).delete();
          } catch (RuntimeException ignored) { }
        }
      }
    }

    @JavascriptInterface
    public synchronized boolean snapshot() {
      if (stagedSlot != null) return true;
      boolean alternate = !getSharedPreferences("training", MODE_PRIVATE)
        .getBoolean(RECOVERY_SLOT, false);
      AtomicFile file = previousState(alternate);
      FileOutputStream output = null;
      try {
        String raw = load();
        if (raw.isEmpty()) return true;
        byte[] bytes = raw.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_BACKUP) return false;
        output = file.startWrite();
        output.write(bytes);
        file.finishWrite(output);
        output = null;
        if (!Arrays.equals(file.readFully(), bytes)) return false;
        stagedSlot = alternate;
        return true;
      } catch (Exception ex) {
        if (output != null) file.failWrite(output);
        return false;
      }
    }

    @JavascriptInterface
    public synchronized String previous() {
      try {
        boolean alternate = stagedSlot != null ? stagedSlot :
          getSharedPreferences("training", MODE_PRIVATE).getBoolean(RECOVERY_SLOT, false);
        return new String(previousState(alternate).readFully(), StandardCharsets.UTF_8);
      } catch (Exception ex) {
        return "";
      }
    }

    @JavascriptInterface
    public void scheduleRest(long endsAtMillis) {
      runOnUiThread(() -> scheduleReminder(endsAtMillis));
    }

    // Only the immutable, packaged animation tree may cross the media bridge.
    @JavascriptInterface
    public String motionData(String file) {
      if (file == null || !file.matches("animations/[0-9]{2,3}-[a-z0-9_-]+/animation\\.webp"))
        return "";
      try (InputStream input = getAssets().open(file);
           ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
        byte[] chunk = new byte[16384];
        int size;
        while ((size = input.read(chunk)) != -1) {
          if (bytes.size() + size > 2 * 1024 * 1024) return "";
          bytes.write(chunk, 0, size);
        }
        return Base64.getEncoder().encodeToString(bytes.toByteArray());
      } catch (Exception ignored) {
        return "";
      }
    }

    @JavascriptInterface
    public void feedback(boolean vibrate, boolean sound) {
      runOnUiThread(() -> {
        if (!RestReminder.foreground) return;
        if (vibrate) web.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
        if (sound && getSystemService(AudioManager.class).getRingerMode() == AudioManager.RINGER_MODE_NORMAL) {
          try {
            ToneGenerator tone = new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 45);
            tone.startTone(ToneGenerator.TONE_PROP_BEEP, 100);
            web.getHandler().postDelayed(tone::release, 250);
          } catch (RuntimeException ignored) {
            // A missing audio device must not stop a workout.
          }
        }
      });
    }

    @JavascriptInterface
    public void exportBackup(String json) {
      requestExport(
        json.getBytes(StandardCharsets.UTF_8),
        "application/json",
        "日跻备份-",
        ".json",
        "备份已保存"
      );
    }

    @JavascriptInterface
    public void exportRaw(String text) {
      requestExport(text.getBytes(StandardCharsets.UTF_8), "text/plain",
        "日跻原始数据-", ".txt", "原始数据已保存");
    }

    @JavascriptInterface
    public void exportJourney(String svg) {
      requestExport(
        svg.getBytes(StandardCharsets.UTF_8),
        "image/svg+xml",
        "日跻训练长卷-",
        ".svg",
        "长卷图片已保存"
      );
    }

    @JavascriptInterface
    public void exportPoster(String base64, boolean share) {
      try {
        if (base64 == null || base64.length() > 4 * ((MAX_BACKUP + 2) / 3))
          throw new IllegalArgumentException();
        byte[] png = Base64.getDecoder().decode(base64);
        if (png.length < 45 || png.length > MAX_BACKUP ||
            ByteBuffer.wrap(png).getLong() != 0x89504e470d0a1a0aL ||
            ByteBuffer.wrap(png).getLong(png.length - 8) != 0x49454e44ae426082L)
          throw new IllegalArgumentException();
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(png, 0, png.length, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0 ||
            (long) bounds.outWidth * bounds.outHeight > 16_000_000)
          throw new IllegalArgumentException();
        if (!share) {
          requestExport(png, "image/png", "日跻训练海报-", ".png", "训练海报已保存");
          return;
        }
        Uri uri = PosterProvider.create(MainActivity.this, png);
        runOnUiThread(() -> {
          Intent send = new Intent(Intent.ACTION_SEND).setType("image/png")
            .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
          send.setClipData(ClipData.newRawUri("日跻训练海报", uri));
          try {
            startActivity(Intent.createChooser(send, "分享训练海报"));
          } catch (RuntimeException e) {
            callback("nativeMessage", "无法打开系统分享，请先保存海报");
          }
        });
      } catch (Exception ex) {
        callback("nativeMessage", "海报无效、过大或无法保存");
      }
    }

    private void requestExport(
      byte[] bytes,
      String mime,
      String prefix,
      String extension,
      String message
    ) {
      if (bytes.length == 0 || bytes.length > MAX_BACKUP) {
        callback("nativeMessage", "导出文件为空或超过 16 MiB");
        return;
      }
      runOnUiThread(() -> {
        if (pendingExport != null) return;
        pendingExport = bytes;
        exportingBackup = mime.equals("application/json");
        exportMessage = message;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
          .addCategory(Intent.CATEGORY_OPENABLE)
          .setType(mime)
          .putExtra(Intent.EXTRA_LOCAL_ONLY, true)
          .putExtra(
            Intent.EXTRA_TITLE,
            prefix +
              new java.text.SimpleDateFormat(
                "yyyy-MM-dd",
                java.util.Locale.ROOT
              ).format(new java.util.Date()) +
              extension
          );
        try {
          startActivityForResult(intent, EXPORT);
        } catch (RuntimeException e) {
          pendingExport = null;
          callback("nativeMessage", "无法打开系统文件选择器");
        }
      });
    }

    @JavascriptInterface
    public void importBackup() {
      runOnUiThread(() ->
        startActivityForResult(
          new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            .putExtra(Intent.EXTRA_LOCAL_ONLY, true),
          IMPORT
        )
      );
    }

    @JavascriptInterface
    public boolean systemLight() {
      // WebView's color-scheme media query reflects the fixed Activity theme.
      int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
      return mode != Configuration.UI_MODE_NIGHT_YES;
    }

    @JavascriptInterface
    public void setTheme(boolean light) {
      runOnUiThread(() -> {
        int background = Color.parseColor(light ? "#f6f7f6" : "#141716");
        root.setBackgroundColor(background);
        web.setBackgroundColor(background);
        getWindow().setStatusBarColor(background);
        getWindow().setNavigationBarColor(
          Color.parseColor(light ? "#ffffff" : "#171b19")
        );
        if (Build.VERSION.SDK_INT >= 30) {
          WindowInsetsController controller = getWindow().getInsetsController();
          if (controller != null) {
            int appearance =
              WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
              WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            controller.setSystemBarsAppearance(
              light ? appearance : 0,
              appearance
            );
          }
        } else getWindow()
          .getDecorView()
          .setSystemUiVisibility(
            light ? android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR |
              android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0
          );
      });
    }
  }

  @Override
  protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (request == PHOTO) {
      ValueCallback<Uri[]> photo = pendingPhoto;
      pendingPhoto = null;
      if (photo == null) return;
      Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
      if (uri == null || !"content".equals(uri.getScheme())) {
        photo.onReceiveValue(null);
        return;
      }
      new Thread(() -> {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        boolean valid;
        try (InputStream in = getContentResolver().openInputStream(uri)) {
          BitmapFactory.decodeStream(in, null, bounds);
          valid = ("image/png".equals(bounds.outMimeType) || "image/jpeg".equals(bounds.outMimeType)) &&
            bounds.outWidth > 0 && bounds.outHeight > 0 &&
            (long) bounds.outWidth * bounds.outHeight <= 64_000_000;
        } catch (Exception ex) {
          valid = false;
        }
        Uri[] chosen = valid ? new Uri[]{uri} : null;
        runOnUiThread(() -> {
          if (isDestroyed()) return;
          photo.onReceiveValue(chosen);
          if (chosen == null) callback("nativeMessage", "请选择有效的本机 JPEG 或 PNG 图片");
        });
      }, "riji-photo").start();
      return;
    }
    if (request != EXPORT && request != IMPORT) return;
    if (result != RESULT_OK || data == null || data.getData() == null) {
      pendingExport = null;
      return;
    }
    byte[] bytes = pendingExport;
    boolean backup = exportingBackup;
    String message = exportMessage;
    pendingExport = null;
    new Thread(() -> transferDocument(request, data.getData(), bytes, backup, message),
      "riji-document").start();
  }

  private void transferDocument(int request, Uri uri, byte[] bytes, boolean backup, String message) {
    try {
      if (request == EXPORT) {
        if (bytes == null) throw new java.io.IOException(
          "Export interrupted"
        );
        try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
          if (out == null) throw new java.io.IOException();
          out.write(bytes);
        }
        if (backup) runOnUiThread(() -> {
          if (!isDestroyed()) web.evaluateJavascript("window.backupSaved?.()", null);
        });
        callback("nativeMessage", message);
      } else if (request == IMPORT) {
        try (
          InputStream in = getContentResolver().openInputStream(uri);
          ByteArrayOutputStream buffer = new ByteArrayOutputStream()
        ) {
          if (in == null) throw new java.io.IOException();
          byte[] chunk = new byte[8192];
          int count;
          while ((count = in.read(chunk)) != -1) {
            if (
              buffer.size() + count > MAX_BACKUP
            ) throw new java.io.IOException("too large");
            buffer.write(chunk, 0, count);
          }
          callback("receiveImport", StandardCharsets.UTF_8.newDecoder()
            .decode(ByteBuffer.wrap(buffer.toByteArray())).toString());
        }
      }
    } catch (Exception e) {
      callback("nativeMessage", "文件操作失败，请检查文件和保存位置");
    }
  }

  private void handleBack() {
    web.evaluateJavascript(
      "window.handleBack && window.handleBack()",
      result -> {
        // A loading or interrupted WebView has not confirmed the root screen.
        if ("false".equals(result)) moveTaskToBack(true);
      }
    );
  }

  @Override
  public boolean onKeyUp(int keyCode, android.view.KeyEvent event) {
    if (
      Build.VERSION.SDK_INT < 33 &&
      keyCode == android.view.KeyEvent.KEYCODE_BACK
    ) {
      handleBack();
      return true;
    }
    return super.onKeyUp(keyCode, event);
  }

  @Override
  protected void onDestroy() {
    if (pendingPhoto != null) pendingPhoto.onReceiveValue(null);
    pendingPhoto = null;
    if (dismissSystemSplash != null) {
      dismissSystemSplash.run();
      dismissSystemSplash = null;
    }
    web.removeJavascriptInterface("NativeStore");
    web.destroy();
    super.onDestroy();
  }
}
