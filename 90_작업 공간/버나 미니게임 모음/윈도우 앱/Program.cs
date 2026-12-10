using System.Diagnostics;
using System.IO.Compression;
using System.Reflection;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        using var window = new GameWindow();
        Application.Run(window);
    }
}

internal sealed class GameWindow : Form
{
    private const string LocalHost = "beona-minigames.local";
    private static readonly Color Surface = Color.FromArgb(22, 30, 24);
    private readonly WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Surface };
    private readonly TableLayoutPanel loading = new()
    {
        Dock = DockStyle.Fill, BackColor = Surface, ColumnCount = 1, RowCount = 5,
    };
    private readonly Label loadingText = new()
    {
        Anchor = AnchorStyles.None, AutoSize = true, Text = "내장 파일을 준비하는 중입니다.",
        MaximumSize = new Size(540, 0),
        TextAlign = ContentAlignment.MiddleCenter, BackColor = Surface,
        ForeColor = Color.FromArgb(244, 238, 216), Font = new Font("맑은 고딕", 13),
    };
    private readonly ProgressBar progress = new()
    {
        Anchor = AnchorStyles.None, Size = new Size(320, 12),
        Margin = new Padding(0, 16, 0, 0),
        Style = ProgressBarStyle.Marquee, MarqueeAnimationSpeed = 32,
        AccessibleName = "미니게임 로딩",
    };

    public GameWindow()
    {
        Text = "버나 미니게임 모음";
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(1200, 800);
        MinimumSize = new Size(640, 480);
        BackColor = Surface;
        loading.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
        loading.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        loading.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        loading.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        loading.RowStyles.Add(new RowStyle(SizeType.Percent, 50));
        loading.Controls.Add(new Label
        {
            Anchor = AnchorStyles.None, AutoSize = true, Text = Text,
            Margin = new Padding(0, 0, 0, 16),
            ForeColor = loadingText.ForeColor, Font = new Font("맑은 고딕", 23, FontStyle.Bold),
        }, 0, 1);
        loading.Controls.Add(loadingText, 0, 2);
        loading.Controls.Add(progress, 0, 3);
        Controls.Add(web);
        Controls.Add(loading);
        loading.BringToFront();
        Shown += async (_, _) => await InitializeAsync();
    }

    private void ShowLoading(string message)
    {
        loadingText.Text = message;
        progress.Show();
        loading.Show();
        loading.BringToFront();
    }

    private void ShowError(string message)
    {
        ShowLoading(message);
        progress.Hide();
    }

    private async Task InitializeAsync()
    {
        try
        {
            string cache = Environment.GetEnvironmentVariable("BEONA_MINIGAMES_CACHE")
                ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "Cellbig", "BeonaMiniGames");
            string bundle = await Bundle.PrepareAsync(Path.GetFullPath(cache));
            if (IsDisposed) return;

            ShowLoading("게임 실행 환경을 여는 중입니다.");
            var options = new CoreWebView2EnvironmentOptions(
                "--disable-background-networking --disable-component-update --no-first-run " +
                "--autoplay-policy=no-user-gesture-required");
            var environment = await CoreWebView2Environment.CreateAsync(Path.Combine(bundle, "runtime"),
                Path.Combine(cache, "browser-data"), options);
            if (IsDisposed) return;
            await web.EnsureCoreWebView2Async(environment);

            var browser = web.CoreWebView2;
            browser.Settings.IsStatusBarEnabled = false;
            browser.Settings.AreDefaultContextMenusEnabled = false;
            browser.Settings.AreDevToolsEnabled = false;
            browser.SetVirtualHostNameToFolderMapping(LocalHost, Path.Combine(bundle, "web"),
                CoreWebView2HostResourceAccessKind.DenyCors);
            ulong activeNavigation = 0;
            browser.NavigationStarting += (_, args) =>
            {
                if (Uri.TryCreate(args.Uri, UriKind.Absolute, out Uri? address) &&
                    address.Scheme == Uri.UriSchemeHttps && address.Host == LocalHost)
                {
                    activeNavigation = args.NavigationId;
                    if (address.Query == "?start=1") ShowLoading("미니게임을 여는 중입니다.");
                    return;
                }
                args.Cancel = true;
                if (args.IsUserInitiated && address?.Scheme == Uri.UriSchemeHttps)
                {
                    try { Process.Start(new ProcessStartInfo(address.AbsoluteUri) { UseShellExecute = true }); }
                    catch (System.ComponentModel.Win32Exception)
                    {
                        MessageBox.Show(this, "기본 브라우저에서 링크를 열 수 없습니다.", Text);
                    }
                }
            };
            browser.NewWindowRequested += (_, args) => args.Handled = true;
            browser.NavigationCompleted += (_, args) =>
            {
                if (args.NavigationId != activeNavigation) return;
                if (args.IsSuccess)
                {
                    loading.Hide();
                    web.Focus();
                }
                else if (args.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
                {
                    ShowError("화면을 열 수 없습니다. 프로그램을 다시 실행해 주세요.");
                }
            };
            ShowLoading("선택 화면을 여는 중입니다.");
            browser.Navigate($"https://{LocalHost}/index.html");
        }
        catch (Exception error) when (!IsDisposed)
        {
            ShowError("미니게임을 실행할 수 없습니다.\r\n\r\n" + error.Message);
        }
        catch (Exception) when (IsDisposed)
        {
            // The window was closed while the embedded runtime was being prepared.
        }
    }
}

internal static class Bundle
{
    private static Stream Read(string name) =>
        Assembly.GetExecutingAssembly().GetManifestResourceStream(name)
        ?? throw new IOException("내장 파일을 찾을 수 없습니다. " + name);

    public static async Task<string> PrepareAsync(string root)
    {
        Directory.CreateDirectory(root);
        using var reader = new StreamReader(Read("payload.sha256"));
        string hash = reader.ReadToEnd().Trim();
        string destination = Path.Combine(root, hash[..16]);
        string marker = Path.Combine(destination, "complete.txt");
        using var gate = await AcquireAsync(Path.Combine(root, "prepare.lock"));
        if (File.Exists(marker) && await File.ReadAllTextAsync(marker) == hash &&
            File.Exists(Path.Combine(destination, "runtime", "msedgewebview2.exe")) &&
            File.Exists(Path.Combine(destination, "web", "index.html")) &&
            File.Exists(Path.Combine(destination, "web", "bell", "index.html")) &&
            File.Exists(Path.Combine(destination, "web", "ensemble", "index.html")))
        {
            return destination;
        }

        await Task.Run(() =>
        {
            using Stream payload = Read("payload.zip");
            if (!Convert.ToHexString(SHA256.HashData(payload)).Equals(hash, StringComparison.OrdinalIgnoreCase))
                throw new IOException("내장 파일의 무결성 검사에 실패했습니다.");
            payload.Position = 0;
            string staging = Path.Combine(root, "prepare-" + Guid.NewGuid().ToString("N"));
            ZipFile.ExtractToDirectory(payload, staging);
            if (Environment.OSVersion.Version.Build < 22000)
            {
                var runtime = new DirectoryInfo(Path.Combine(staging, "runtime"));
                DirectorySecurity acl = runtime.GetAccessControl();
                foreach (string sid in new[] { "S-1-15-2-1", "S-1-15-2-2" })
                {
                    acl.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(sid),
                        FileSystemRights.ReadAndExecute, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit,
                        PropagationFlags.None, AccessControlType.Allow));
                }
                runtime.SetAccessControl(acl);
            }
            File.WriteAllText(Path.Combine(staging, "complete.txt"), hash);
            if (Directory.Exists(destination))
                Directory.Move(destination, destination + ".incomplete-" + Guid.NewGuid().ToString("N"));
            Directory.Move(staging, destination);
        });
        return destination;
    }

    private static async Task<FileStream> AcquireAsync(string file)
    {
        var elapsed = Stopwatch.StartNew();
        while (true)
        {
            try { return new FileStream(file, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None); }
            catch (IOException) when (elapsed.Elapsed < TimeSpan.FromMinutes(2))
            {
                await Task.Delay(250);
            }
        }
    }
}
